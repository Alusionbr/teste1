// Tela "Auditoria e insights". Só monta o HTML; as regras ficam em auditoria.ts.
// Recebe as funções de desenho do app (esc, brl, button, icon) para manter o
// mesmo visual e poder ser testada sem navegador.
import { addMonths } from "../logic.ts";
import {
  agruparAchados,
  dataComSemana,
  divisoes,
  gastosPorDiaDaSemana,
  inconsistencias,
  insights,
  observacoes,
  periodoAuditoria,
  quemPagouACasa,
  resumoConsumo,
  type Achado,
  type Nivel,
} from "./auditoria.ts";
import type { Data, Entry } from "./model.ts";

export interface Contexto {
  hoje: string;
  mes: string;
  periodo: "month" | "3m" | "all";
  nomeMes: (mes: string) => string;
  esc: (valor: unknown) => string;
  brl: (centavos: number) => string;
  button: (acao: string, texto: string, tipo?: string, extra?: string) => string;
  icon: (nome: string) => string;
  nome: (userId: string) => string;
  podeEditar: (entry: Entry) => boolean;
}

const nivelNome: Record<Nivel, string> = { alta: "Resolver primeiro", media: "Conferir", baixa: "Ajuste fino" };
function auditoriaLinha(c: Contexto, entry: Entry) {
  const { esc, brl, button } = c;
  const pode = c.podeEditar(entry);
  return `<li class="audit-entry"><div><b>${esc(entry.description)}</b><small>${esc(dataComSemana(entry.date))} · ${esc(c.nome(entry.owner_id))}${entry.payee ? ` · ${esc(entry.payee)}` : ""} · ${esc(entry.category)}</small></div><strong>${brl(entry.amount_cents)}</strong>${pode ? button("edit-entry", "Editar", "text-button", `data-id="${esc(entry.id)}"`) : ""}</li>`;
}
function auditoriaAchado(c: Contexto, item: Achado) {
  const { esc, brl } = c;
  return `<article class="audit-item nivel-${item.nivel}"><div class="audit-item-head"><span class="audit-nivel">${nivelNome[item.nivel]}</span><strong>${esc(item.titulo)}</strong>${item.valor_cents ? `<em>${brl(item.valor_cents)}</em>` : ""}</div><p>${esc(item.motivo)}</p><p class="audit-sugestao">${esc(item.sugestao)}</p>${item.entries.length ? `<ul class="audit-entries">${item.entries.map((e) => auditoriaLinha(c, e)).join("")}</ul>` : ""}${item.tipo === "fatura" && !item.entries.length ? c.button("nav", "Abrir o Ajudante", "text-button", 'data-page="assistant"') : item.tipo === "fixa" ? c.button("nav", "Abrir Planejamento", "text-button", 'data-page="planning"') : item.tipo === "saldo" ? c.button("nav", "Abrir contas", "text-button", 'data-page="accounts"') : ""}</article>`;
}
export function telaAuditoria(data: Data, c: Contexto) {
  const { esc, brl, button, icon } = c;
  const hoje = c.hoje, month = c.mes, auditPeriod = c.periodo, monthName = c.nomeMes;
  const periodo = periodoAuditoria(auditPeriod, month, data.entries);
  const titulo = auditPeriod === "month" ? monthName(month) : auditPeriod === "3m" ? `${monthName(addMonths(month, -2))} a ${monthName(month)}` : "todo o histórico";
  const achados = inconsistencias(data, periodo, hoje);
  const grupos = agruparAchados(achados);
  const contagem = (n: Nivel) => achados.filter((a) => a.nivel === n).length;
  const resumo = resumoConsumo(data.entries, periodo);
  const dicas = insights(data, periodo, hoje);
  const obs = observacoes(data.entries, periodo);
  const divs = divisoes(data.entries, periodo).filter((d) => d.soma_ok);
  const casa = quemPagouACasa(data, periodo);
  const dias = gastosPorDiaDaSemana(data.entries, periodo);
  const pico = Math.max(1, ...dias.map((d) => d.total));
  const topo = [...dias].sort((a, b) => b.total - a.total)[0];
  const intro = `<section class="page-intro"><div><h2>Auditoria e insights</h2><p>O que não fecha, os recados escritos nos lançamentos, as contas divididas e em que dia da semana o dinheiro mais sai. Tudo calculado por regras fixas; nada é alterado sozinho.</p></div><div class="period-switch" role="group" aria-label="Período da auditoria">${button("audit-period", "Mês", auditPeriod === "month" ? "active" : "", 'data-period="month"')}${button("audit-period", "3 meses", auditPeriod === "3m" ? "active" : "", 'data-period="3m"')}${button("audit-period", "Tudo", auditPeriod === "all" ? "active" : "", 'data-period="all"')}</div></section>`;
  const numeros = `<section class="analysis-summary audit-summary"><article class="analysis-total"><span>Resolver primeiro</span><strong>${contagem("alta")}</strong><small>Vencidos, faturas abertas e fixas sem lançamento</small></article><article class="analysis-total"><span>Conferir</span><strong>${contagem("media")}</strong><small>Repetidos, sem conta, categoria e valor estranho</small></article><article class="analysis-total"><span>Consumo · ${esc(titulo)}</span><strong>${brl(resumo.consumo)}</strong><small>De ${brl(resumo.lancado)} lançados, sem dívida antiga, juros e taxas</small></article></section>`;
  const blocoDicas = `<section class="panel audit-insights"><div class="panel-title"><div><span class="eyebrow">INSIGHTS</span><h3>O que os números mostram</h3></div></div>${dicas.map((d) => `<article class="insight ${d.tom === "atencao" ? "warning" : ""}"><span>${icon(d.tom === "bom" ? "check" : "auditoria")}</span><div><strong>${esc(d.titulo)}</strong><p>${esc(d.texto)}</p></div></article>`).join("") || '<p class="fine">Sem lançamentos no período.</p>'}</section>`;
  const blocoAchados = `<section class="panel"><div class="panel-title"><div><span class="eyebrow">INCONSISTÊNCIAS</span><h3>O que não fecha · ${esc(titulo)}</h3></div><span class="badge">${achados.length}</span></div>${grupos.length ? grupos.map((g) => `<details class="audit-group nivel-${g.nivel}" ${g.nivel === "alta" ? "open" : ""}><summary><span>${esc(g.nome)}</span><span class="audit-group-meta">${g.itens.length} · ${brl(g.valor_cents)}</span></summary>${g.itens.slice(0, 40).map((a) => auditoriaAchado(c, a)).join("")}${g.itens.length > 40 ? `<p class="fine">Mais ${g.itens.length - 40} itens neste grupo. Escolha um período menor para ver todos.</p>` : ""}</details>`).join("") : '<p class="fine">Nenhuma inconsistência encontrada no período.</p>'}</section>`;
  const blocoObs = `<section class="panel"><div class="panel-title"><div><span class="eyebrow">OBSERVAÇÕES</span><h3>Recados escritos nos lançamentos</h3></div><span class="badge">${obs.length}</span></div>${obs.length ? `<ul class="audit-entries">${obs.map((o) => `<li class="audit-entry"><div><b>${esc(o.entry.description.replace(/\s*\([^)]*\)/g, ""))}</b><small>${esc(dataComSemana(o.entry.date))} · ${esc(c.nome(o.entry.owner_id))}</small><span class="audit-obs">${o.textos.map(esc).join(" · ")}</span></div><strong>${brl(o.entry.amount_cents)}</strong>${c.podeEditar(o.entry) ? button("edit-entry", "Editar", "text-button", `data-id="${esc(o.entry.id)}"`) : ""}</li>`).join("")}</ul>` : '<p class="fine">Nenhum recado no período. Para deixar um, escreva entre parênteses na descrição, por exemplo “Netflix (metade é da minha mãe)”.</p>'}</section>`;
  const totalOutros = divs.reduce((s, d) => s + d.outros_cents, 0);
  const blocoDiv = `<section class="panel"><div class="panel-title"><div><span class="eyebrow">PAGAMENTOS DIVIDIDOS</span><h3>Quanto cabe a cada um</h3></div><strong>${brl(totalOutros)}</strong></div>${divs.length ? `<div class="chart-data-table"><table><thead><tr><th>Lançamento</th><th>Total</th><th>Outra pessoa</th><th>Fica para a casa</th></tr></thead><tbody>${divs.map((d) => `<tr><th>${esc(d.entry.description)}<small>${esc(dataComSemana(d.entry.date))} · ${esc(d.regra)}</small></th><td>${brl(d.entry.amount_cents)}</td><td>${brl(d.outros_cents)}<small>${esc(d.quem)}</small></td><td>${brl(d.casa_cents)}</td></tr>`).join("")}</tbody></table></div><p class="fine">${brl(totalOutros)} são de outras pessoas: confirme se já foram devolvidos. A divisão é lida do texto da observação.</p>` : '<p class="fine">Nenhum lançamento com divisão escrita. Escreva “metade”, “dividido entre 3” ou “R$ 55 da Bia” na observação.</p>'}${casa.pessoas.length ? `<div class="audit-split"><h4>Quem pagou os gastos da casa</h4>${casa.pessoas.map((p) => `<p class="detail-line">${esc(p.nome)} <strong>${brl(p.total)}</strong></p>`).join("")}${casa.pessoas.length >= 2 ? `<p class="fine">Se a casa fosse dividida meio a meio, cada um ficaria com ${brl(casa.metade)}. ${esc(casa.pessoas[0].nome)} pagou ${brl(casa.diferenca)} a mais que a metade. É só uma simulação; nada é lançado.</p>` : `<p class="fine">Só uma pessoa tem gastos da casa visíveis neste período.</p>`}</div>` : ""}</section>`;
  const blocoDias = `<section class="panel"><div class="panel-title"><div><span class="eyebrow">DIAS DA SEMANA</span><h3>Em que dia o dinheiro mais sai</h3></div></div>${topo && topo.total ? `<div class="audit-week" role="img" aria-label="Gastos de consumo por dia da semana">${dias.map((d) => `<div class="audit-week-row ${d === topo ? "is-top" : ""}"><span class="audit-week-day">${esc(d.nome)}</span><div class="audit-week-bar"><b style="width:${Math.round((d.total / pico) * 100)}%"></b></div><strong>${brl(d.total)}</strong><small>${Math.round(d.parte * 100)}% · ${d.quantidade} gasto(s) · média ${brl(d.mediaPorDia)} por ${esc(d.nome)}${d.categoriaPrincipal ? ` · mais em ${esc(d.categoriaPrincipal)}` : ""}</small></div>`).join("")}</div><p class="fine">Conta a data da compra (não a da fatura) e só o consumo: juros, taxas, dívida antiga e pagamentos de fatura ficam fora. A média divide pelo número de ${esc(topo.nome)}s do período, para comparar dias de forma justa.</p>` : '<p class="fine">Sem gastos de consumo no período.</p>'}</section>`;
  const regras = `<details class="panel audit-rules"><summary>Como as regras funcionam</summary><ul><li><b>Repetido provável:</b> mesmo valor (até 5 centavos de diferença) no mesmo dia ou no dia seguinte, em qualquer cartão ou conta.</li><li><b>Repetido possível:</b> mesmo valor e descrição parecida em até 35 dias. Assinaturas e contas fixas ficam fora.</li><li><b>Fatura que não fecha:</b> passou o vencimento (contando o próximo dia útil) e falta valor; pagamento maior que as compras; ou pagamento depois do vencimento.</li><li><b>Conta fixa não lançada:</b> despesa fixa dos últimos 3 meses sem lançamento do mês, depois do dia do vencimento.</li><li><b>Valor fora do normal:</b> acima de R$ 1.000 e pelo menos 5 vezes o gasto comum da categoria.</li><li><b>Dívida antiga como gasto:</b> descrição com “sobra do mês”, “saldo anterior” ou “parcelamento de cartão/fatura”.</li><li><b>Observação:</b> texto entre parênteses na descrição, depois de “obs:”, ou anotação no campo de onde foi.</li><li><b>Divisão:</b> “metade”/“50%”, “dividido entre N” ou um valor em R$ seguido do nome de quem paga essa parte.</li></ul><p class="fine">As regras só leem o que sua conta pode ver. Para corrigir, toque em Editar; para avisar um erro da regra, use o botão de relatar problema.</p></details>`;
  return `${intro}${numeros}${blocoDicas}${blocoAchados}<div class="analysis-breakdown">${blocoDias}${blocoDiv}</div>${blocoObs}${regras}`;
}
