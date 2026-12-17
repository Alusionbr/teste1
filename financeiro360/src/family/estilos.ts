// Estilos visuais do Financeiro360: escolha do estilo e da cor de destaque.
// Só aparência. Fica guardado no próprio aparelho (localStorage), por usuário,
// sem tabela, coluna ou migração no banco. Quem usa o app escolhe o seu.

export const estilos = ["calmo", "caderno", "feira", "noturno"] as const;
export type EstiloNovo = typeof estilos[number];
export type Estilo = EstiloNovo | "original";
export const estiloPadrao: EstiloNovo = "calmo";

export interface EstiloInfo {
  nome: string;
  descricao: string;
  /** Cor de destaque do estilo (usada quando a pessoa não escolheu outra). */
  cor: string;
  /** Fundo do cartão do estilo; serve para checar o contraste da cor escolhida. */
  papel: string;
  fundo: string;
  escuro: boolean;
}

export const estiloInfo: Record<EstiloNovo, EstiloInfo> = {
  calmo: { nome: "Calmo", descricao: "Limpo e leve, um destaque só", cor: "#4338ca", papel: "#ffffff", fundo: "#f5f6f3", escuro: false },
  caderno: { nome: "Caderno", descricao: "Papel, tinta e marca-texto", cor: "#1f3f73", papel: "#fbf6ec", fundo: "#f2eadb", escuro: false },
  feira: { nome: "Feira", descricao: "Cores fortes e contorno grosso", cor: "#c2441c", papel: "#fffaf0", fundo: "#fdf1df", escuro: false },
  noturno: { nome: "Noturno", descricao: "Escuro, números em fonte fixa", cor: "#e6b04a", papel: "#1a1d1b", fundo: "#111312", escuro: true },
};

export const coresSugeridas = [
  { id: "indigo", nome: "Índigo", hex: "#4338ca" },
  { id: "cobalto", nome: "Cobalto", hex: "#2447d6" },
  { id: "violeta", nome: "Violeta", hex: "#6a43d6" },
  { id: "ameixa", nome: "Ameixa", hex: "#8a2f7e" },
  { id: "petroleo", nome: "Azul petróleo", hex: "#14506e" },
  { id: "verde", nome: "Verde", hex: "#0e6655" },
  { id: "terracota", nome: "Terracota", hex: "#c2441c" },
  { id: "ambar", nome: "Âmbar", hex: "#b45309" },
] as const;

export interface Aparencia {
  estilo: Estilo;
  /** Cor de destaque escolhida (#rrggbb) para cada estilo; sem entrada, vale a cor do próprio estilo. */
  cores: Partial<Record<EstiloNovo, string>>;
}

export const aparenciaPadrao = (): Aparencia => ({ estilo: estiloPadrao, cores: {} });
/** Cor de destaque escolhida para o estilo em uso, ou null se a pessoa não escolheu outra. */
export const corEscolhida = (ap: Aparencia): string | null => (ap.estilo === "original" ? null : ap.cores[ap.estilo] ?? null);
/** Devolve a aparência com a cor do estilo em uso trocada (null volta à cor do estilo). */
export function comCor(ap: Aparencia, cor: string | null): Aparencia {
  if (ap.estilo === "original") return ap;
  const cores = { ...ap.cores };
  const valida = normalizarCor(cor);
  if (valida) cores[ap.estilo] = valida; else delete cores[ap.estilo];
  return { estilo: ap.estilo, cores };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function normalizarEstilo(valor: unknown): Estilo {
  return valor === "original" || (estilos as readonly string[]).includes(valor as string) ? (valor as Estilo) : estiloPadrao;
}
export function normalizarCor(valor: unknown): string | null {
  return typeof valor === "string" && HEX.test(valor) ? valor.toLowerCase() : null;
}
export function normalizarAparencia(entrada: unknown): Aparencia {
  const o = (entrada && typeof entrada === "object" ? entrada : {}) as { estilo?: unknown; cores?: unknown };
  const bruto = (o.cores && typeof o.cores === "object" ? o.cores : {}) as Record<string, unknown>;
  const cores: Aparencia["cores"] = {};
  for (const id of estilos) { const c = normalizarCor(bruto[id]); if (c) cores[id] = c; }
  return { estilo: normalizarEstilo(o.estilo), cores };
}

/** Próximo estilo da lista; usado pelo botão de trocar com um toque no celular. */
export function proximoEstilo(atual: Estilo): EstiloNovo {
  const i = (estilos as readonly string[]).indexOf(atual);
  return estilos[(i + 1) % estilos.length];
}

// ---------- cor e contraste ----------
const canal = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
function luminancia(hex: string) {
  const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(canal(hex, 0)) + 0.7152 * f(canal(hex, 1)) + 0.0722 * f(canal(hex, 2));
}
export function contraste(a: string, b: string) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
function misturar(hex: string, alvo: string, parte: number) {
  const m = (i: number) => Math.round(canal(hex, i) * (1 - parte) + canal(alvo, i) * parte).toString(16).padStart(2, "0");
  return `#${m(0)}${m(1)}${m(2)}`;
}
/** Texto que fica legível em cima da cor: branco ou quase preto, o que tiver mais contraste. */
export function textoSobre(cor: string) {
  return contraste(cor, "#ffffff") >= contraste(cor, "#14110c") ? "#ffffff" : "#14110c";
}
/** Clareia ou escurece a cor até ela ser legível como texto no fundo dado (mínimo 4,5:1). */
export function corLegivel(cor: string, fundo: string, minimo = 4.5) {
  if (contraste(cor, fundo) >= minimo) return cor;
  const alvo = luminancia(fundo) > 0.4 ? "#000000" : "#ffffff";
  let atual = cor;
  for (let passo = 1; passo <= 25 && contraste(atual, fundo) < minimo; passo++) atual = misturar(cor, alvo, passo * 0.04);
  return atual;
}

export interface CoresDestaque { destaque: string; sobre: string; texto: string }
/** Cores derivadas da cor de destaque para o estilo dado (preenchimento, texto sobre ele e texto de destaque). */
export function coresDoDestaque(estilo: EstiloNovo, cor: string | null): CoresDestaque {
  const info = estiloInfo[estilo];
  const destaque = cor ?? info.cor;
  return { destaque, sobre: textoSobre(destaque), texto: corLegivel(destaque, info.papel) };
}

// ---------- armazenamento (um aparelho, uma pessoa) ----------
export interface ArmazenamentoSimples { getItem(chave: string): string | null; setItem(chave: string, valor: string): void }
const CHAVE = "fin360.estilo";
const chaveDe = (usuario?: string) => (usuario ? `${CHAVE}:${usuario}` : CHAVE);

export function lerAparencia(depo: ArmazenamentoSimples | undefined, usuario?: string): Aparencia {
  try {
    const bruto = depo?.getItem(chaveDe(usuario)) ?? depo?.getItem(CHAVE);
    return bruto ? normalizarAparencia(JSON.parse(bruto)) : aparenciaPadrao();
  } catch {
    return aparenciaPadrao();
  }
}
export function salvarAparencia(depo: ArmazenamentoSimples | undefined, usuario: string | undefined, ap: Aparencia) {
  const texto = JSON.stringify(normalizarAparencia(ap));
  try {
    depo?.setItem(CHAVE, texto);
    if (usuario) depo?.setItem(chaveDe(usuario), texto);
  } catch { /* armazenamento cheio ou bloqueado: a escolha vale só até recarregar */ }
}

/** Tema efetivo: os estilos novos definem o próprio claro/escuro; o visual anterior segue a preferência da conta. */
export function temaEfetivo(ap: Aparencia, preferencia: "system" | "light" | "dark") {
  return ap.estilo === "original" ? preferencia : estiloInfo[ap.estilo].escuro ? "dark" : "light";
}

/** Escreve os atributos e as variáveis de cor na raiz da página. */
export function aplicarAparencia(raiz: HTMLElement, ap: Aparencia) {
  raiz.dataset.estilo = ap.estilo;
  if (ap.estilo === "original") {
    delete raiz.dataset.estiloAtivo;
    for (const v of ["--e-accent", "--e-on-accent", "--e-accent-ink"]) raiz.style.removeProperty(v);
    return;
  }
  raiz.dataset.estiloAtivo = "sim";
  const cor = corEscolhida(ap);
  const c = coresDoDestaque(ap.estilo, cor);
  if (cor) {
    raiz.style.setProperty("--e-accent", c.destaque);
    raiz.style.setProperty("--e-on-accent", c.sobre);
    raiz.style.setProperty("--e-accent-ink", c.texto);
  } else {
    // Sem cor própria: vale a do estilo, definida no CSS.
    for (const v of ["--e-accent", "--e-on-accent", "--e-accent-ink"]) raiz.style.removeProperty(v);
  }
}
