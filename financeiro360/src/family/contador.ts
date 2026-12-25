// Contador: confere os lançamentos de um mês e explica o resultado em frases.
//
// Regras fixas e só leitura: nada aqui grava, corrige ou apaga lançamento.
//   conferirMes  → o que falta, está estranho ou não dá para explicar
//   explicarMes  → quanto entrou, saiu, sobrou, o que pesou e o que mudou
// As contas vencidas vêm prontas do Ajudante, para as duas telas nunca discordarem.
import { addMonths } from "../logic.ts";
import type { Obligation } from "./assistant.ts";
import { financialTotals, spendingGroups } from "./insights.ts";
import { invoiceMismatches, monthName, spendValue, type Account, type Data, type Debt, type Entry } from "./model.ts";

export type GrupoId = "receita" | "vencidas" | "origem" | "repetidos" | "outros" | "sem-conta" | "fatura" | "contas" | "dividas";
export interface Pendencia {
  /** Identifica o ponto e o conteúdo dele: se o lançamento mudar, "está certo" deixa de valer. */
  chave: string;
  titulo: string;
  detalhe: string;
  cents: number | null;
  entry?: Entry;
  /** Lançamentos iguais a `entry`, incluindo ele. */
  iguais?: Entry[];
  obligation?: Obligation;
  account?: Account;
  debt?: Debt;
}
export interface Grupo {
  id: GrupoId;
  titulo: string;
  porque: string;
  /** Como dizer que não há nada a apontar neste grupo. */
  semNada: string;
  /** "mes": muda conforme o mês escolhido. "cadastro": vale para o app todo. */
  tipo: "mes" | "cadastro";
  itens: Pendencia[];
}
export interface Conferencia {
  month: string;
  situacao: "fechado" | "andamento" | "futuro";
  grupos: Grupo[];
  /** Conferências do mês sem nada a apontar. */
  emOrdem: string[];
  /** Pontos do mês ainda sem resposta (o cadastro não entra na conta). */
  abertos: number;
  confirmados: Pendencia[];
}
export interface OpcoesDaConferencia {
  hoje: string;
  vencidas: Obligation[];
  /** Só aponta o que a pessoa pode corrigir. */
  podeCorrigir: (registro: { owner_id: string }) => boolean;
  confirmados?: ReadonlySet<string>;
  /** Compras já confirmadas na tela "Conferir compras fora da data". */
  faturasConferidas?: ReadonlySet<string>;
}

const br = (iso: string) => iso.split("-").reverse().join("/");
const plano = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const A_REVISAR = /revisar|confirmar/;
const VAGA = /^(outros?|outras|diversos|sem categoria)$/;
const digital = (entry: Entry) => [entry.id, entry.kind, entry.date, entry.amount_cents, plano(entry.category), entry.account_id || ""].join("|");
const assinatura = (entry: Entry) => JSON.stringify([entry.owner_id, entry.kind, entry.payment, entry.date, entry.amount_cents,
  entry.card_id, entry.account_id, entry.target_account_id, entry.debt_id, entry.installments, plano(entry.description)]);

/** O lançamento ainda não diz para que foi ou de onde veio. */
export const precisaDeOrigem = (entry: Entry) => entry.status === "pending_review" || A_REVISAR.test(plano(entry.category));

export function situacaoDoMes(month: string, hoje: string): Conferencia["situacao"] {
  const atual = hoje.slice(0, 7);
  return month < atual ? "fechado" : month === atual ? "andamento" : "futuro";
}

/** Lançamentos com tudo igual no mesmo dia. Podem ser cópia ou duas compras iguais de verdade. */
export function repetidosDoMes(entries: Entry[]): Entry[][] {
  const grupos = new Map<string, Entry[]>();
  for (const entry of entries) {
    const chave = assinatura(entry);
    grupos.set(chave, [...(grupos.get(chave) || []), entry]);
  }
  return [...grupos.values()].filter((grupo) => grupo.length > 1);
}

export function conferirMes(data: Data, month: string, opcoes: OpcoesDaConferencia): Conferencia {
  const { hoje, vencidas, podeCorrigir, confirmados = new Set<string>(), faturasConferidas = new Set<string>() } = opcoes;
  const situacao = situacaoDoMes(month, hoje);
  const doMes = data.entries.filter((entry) => entry.date.startsWith(month) && podeCorrigir(entry))
    .sort((a, b) => a.date.localeCompare(b.date) || b.amount_cents - a.amount_cents);
  const validos = doMes.filter((entry) => entry.status !== "pending_review");
  const ponto = (tipo: string, entry: Entry, detalhe = entry.category): Pendencia => ({
    chave: `${tipo}:${digital(entry)}`, titulo: entry.description, detalhe: `${br(entry.date)} · ${detalhe}`, cents: entry.amount_cents, entry });

  // Só cobra receita de mês que já terminou: no mês em andamento ela ainda pode entrar.
  const totais = financialTotals(validos, month);
  const semReceita: Pendencia[] = situacao === "fechado" && totais.received === 0 && totais.spending > 0
    ? [{ chave: `receita:${month}`, titulo: `Nenhuma receita recebida em ${monthName(month)}`,
      detalhe: "Há gastos no mês, mas nenhum dinheiro entrando.", cents: null }] : [];
  const origem = doMes.filter(precisaDeOrigem);
  const jaNaOrigem = new Set(origem.map((entry) => entry.id));

  const grupos: Grupo[] = [
    { id: "receita", tipo: "mes", titulo: "Receita do mês", semNada: "Receita lançada", porque: "Sem o que entrou, o mês parece ter fechado todo no vermelho.", itens: semReceita },
    { id: "vencidas", tipo: "mes", titulo: "Vencidas sem pagamento registrado", semNada: "Nada vencido em aberto", porque: "Ou estão atrasadas, ou já foram pagas e ninguém anotou.",
      itens: vencidas.filter((item) => item.overdue && item.due.startsWith(month)).map((obligation) => ({
        chave: `vencida:${obligation.key}:${obligation.amount_cents}`, titulo: obligation.title, detalhe: obligation.detail,
        cents: obligation.amount_cents, obligation })) },
    { id: "origem", tipo: "mes", titulo: "Sem origem ou destino definido", semNada: "Tudo com origem e destino", porque: "Pode haver gasto ou receita escondido aqui. Escolha a categoria certa.",
      itens: origem.map((entry) => ponto("origem", entry, entry.status === "pending_review" ? `${entry.category} · em revisão` : entry.category)) },
    { id: "repetidos", tipo: "mes", titulo: "Lançamentos repetidos", semNada: "Nenhum repetido", porque: "Mesma data, valor e descrição. Podem ser cópia ou duas compras iguais de verdade.",
      itens: repetidosDoMes(doMes).map((iguais) => ({ ...ponto("repetido", iguais[0], `aparece ${iguais.length} vezes`),
        chave: `repetido:${iguais.map(digital).sort().join("+")}`, iguais })) },
    { id: "outros", tipo: "mes", titulo: "Gastos em “Outros”", semNada: "Nenhum gasto em “Outros”", porque: "O resumo não consegue dizer para onde foi esse dinheiro.",
      itens: validos.filter((entry) => entry.kind === "expense" && !jaNaOrigem.has(entry.id) && (VAGA.test(plano(entry.category)) || !entry.category.trim()))
        .map((entry) => ponto("outros", entry)) },
    { id: "sem-conta", tipo: "mes", titulo: "Pagos sem dizer de qual conta", semNada: "Pagamentos com conta informada", porque: "Eles não descem do saldo de nenhuma conta, e o saldo não bate com o banco.",
      itens: validos.filter((entry) => entry.payment === "cash" && entry.status === "paid" && !entry.account_id && entry.kind !== "transfer")
        .map((entry) => ponto("sem-conta", entry)) },
    { id: "fatura", tipo: "mes", titulo: "Compras em fatura diferente da data", semNada: "Compras na fatura da data", porque: "Podem estar certas, se o banco cobrou em outra fatura.",
      itens: invoiceMismatches(data).filter(({ entry }) => entry.date.startsWith(month) && podeCorrigir(entry) && !faturasConferidas.has(entry.id))
        .map(({ entry, card, current }) => ({ ...ponto("fatura", entry, card.name), chave: `fatura:${entry.id}:${current}` })) },
    { id: "contas", tipo: "cadastro", titulo: "Contas sem saldo informado", semNada: "Contas com saldo", porque: "O saldo total da casa fica incompleto.",
      itens: data.accounts.filter((account) => podeCorrigir(account) && (account.opening_cents === null || !account.balance_date))
        .map((account) => ({ chave: `conta:${account.id}`, titulo: account.name, detalhe: "Falta o saldo e a data dele", cents: null, account })) },
    { id: "dividas", tipo: "cadastro", titulo: "Dívidas sem saldo devedor", semNada: "Dívidas com saldo", porque: "Não dá para saber quanto falta pagar.",
      itens: data.debts.filter((debt) => podeCorrigir(debt) && debt.balance_cents === null)
        .map((debt) => ({ chave: `divida:${debt.id}`, titulo: debt.name, detalhe: debt.creditor, cents: null, debt })) },
  ];
  const abertosPorGrupo = grupos.map((grupo) => ({ ...grupo, itens: grupo.itens.filter((item) => !confirmados.has(item.chave)) }));
  return {
    month, situacao,
    grupos: abertosPorGrupo.filter((grupo) => grupo.itens.length),
    emOrdem: situacao === "futuro" || !doMes.length ? [] : abertosPorGrupo
      .filter((grupo) => grupo.tipo === "mes" && !grupo.itens.length && !(grupo.id === "receita" && situacao !== "fechado")).map((grupo) => grupo.semNada),
    abertos: abertosPorGrupo.reduce((soma, grupo) => soma + (grupo.tipo === "mes" ? grupo.itens.length : 0), 0),
    confirmados: grupos.flatMap((grupo) => grupo.itens.filter((item) => confirmados.has(item.chave))),
  };
}

/** Pedaço de frase: texto, ou valor em centavos (a tela formata e pode esconder). */
export type Trecho = string | { cents: number };
export interface Explicacao {
  month: string;
  temMovimento: boolean;
  entrou: number;
  saiu: number;
  /** Entrou menos o que saiu das contas. Negativo = faltou. */
  sobrou: number;
  gastos: number;
  frases: Trecho[][];
}

const valor = (cents: number): Trecho => ({ cents: Math.abs(cents) });

export function explicarMes(data: Data, month: string, hoje: string): Explicacao {
  const situacao = situacaoDoMes(month, hoje);
  const anterior = addMonths(month, -1);
  // No mês em andamento, compara só até o mesmo dia: mês pela metade contra mês inteiro enganaria.
  const corte = situacao === "andamento" ? hoje.slice(8) : "31";
  const ate = (alvo: string) => data.entries.filter((entry) => entry.status !== "pending_review" &&
    entry.date.startsWith(alvo) && entry.date.slice(8) <= corte);
  const atuais = ate(month), passados = ate(anterior);
  const agora = financialTotals(atuais, month), antes = financialTotals(passados, anterior);
  const sobrou = agora.received - agora.paid;
  const base = { month, entrou: agora.received, saiu: agora.paid, sobrou, gastos: agora.spending };
  if (!atuais.length) return { ...base, temMovimento: false, frases: [] };

  const frases: Trecho[][] = [];
  const nome = monthName(month);
  const quando = situacao === "andamento" ? `Até agora, em ${nome},` : `Em ${nome},`;
  const daEmpresa = atuais.filter((entry) => entry.kind === "income" && entry.status === "paid" && entry.area === "business")
    .reduce((soma, entry) => soma + entry.amount_cents, 0);
  // Os totais já aparecem em destaque na tela: as frases dizem só o que eles não mostram.
  if (!agora.received) frases.push([`${quando} nenhuma receita recebida foi lançada.`]);
  else if (daEmpresa === agora.received) frases.push([`${quando} todo o dinheiro que entrou está marcado como Empresa.`]);
  else if (daEmpresa) frases.push([`${quando} `, valor(daEmpresa), " do que entrou veio da Empresa."]);
  const grupos = spendingGroups({ ...data, entries: atuais }, month);
  if (agora.spending > 0) {
    const maiores = grupos.filter((grupo) => grupo.total > 0).slice(0, 3);
    frases.push(["O que mais pesou nos gastos: ",
      ...maiores.flatMap((grupo, index): Trecho[] => [index ? (index === maiores.length - 1 ? " e " : ", ") : "", `${grupo.name} (`, valor(grupo.total), ")"]), "."]);
    const maior = atuais.filter((entry) => spendValue(entry) > 0).sort((a, b) => b.amount_cents - a.amount_cents)[0];
    if (maior) frases.push([`O maior gasto foi “${maior.description}”, de `, valor(maior.amount_cents), `, em ${br(maior.date)}.`]);
  }
  if (antes.spending > 0 && agora.spending > 0) {
    const diferenca = agora.spending - antes.spending;
    const referencia = situacao === "andamento" ? `${monthName(anterior)} até o dia ${Number(corte)}` : monthName(anterior);
    frases.push(diferenca === 0 ? [`Os gastos ficaram iguais aos de ${referencia}.`]
      : ["Os gastos ficaram ", valor(diferenca), ` ${diferenca > 0 ? "acima" : "abaixo"} de ${referencia}.`]);
    const antigos = new Map(spendingGroups({ ...data, entries: passados }, anterior).map((grupo) => [grupo.name, grupo.total]));
    const novos = new Map(grupos.map((grupo) => [grupo.name, grupo.total]));
    const mudancas = [...new Set([...antigos.keys(), ...novos.keys()])]
      .map((name) => ({ name, cents: (novos.get(name) || 0) - (antigos.get(name) || 0) })).sort((a, b) => b.cents - a.cents);
    const subiu = mudancas[0], caiu = mudancas[mudancas.length - 1];
    const partes: Trecho[] = [];
    if (subiu && subiu.cents > 0) partes.push(`O que mais aumentou foi ${subiu.name} (mais `, valor(subiu.cents), ")");
    if (caiu && caiu.cents < 0) partes.push(partes.length ? ` e o que mais diminuiu foi ${caiu.name} (menos ` : `O que mais diminuiu foi ${caiu.name} (menos `, valor(caiu.cents), ")");
    if (partes.length) frases.push([...partes, "."]);
  }
  const semOrigem = data.entries.filter((entry) => entry.date.startsWith(month) && entry.kind === "transfer" && precisaDeOrigem(entry))
    .reduce((soma, entry) => soma + entry.amount_cents, 0);
  if (semOrigem) frases.push(["Ficaram fora destas contas ", valor(semOrigem), " em transferências sem origem definida."]);
  return { ...base, temMovimento: true, frases };
}
