// Lógica do detalhe de uma conta (Saldos e dívidas, no Início). Só números: não toca em dados nem em tela.

export type LinhaSaldo = { entry: { date: string }; after: number | null };
export type PontoSaldo = { date: string; cents: number };

/** Saldo depois de cada movimento do período, do mais antigo para o mais novo. Ignora linhas sem saldo calculado. */
export function serieSaldo(rows: LinhaSaldo[]): PontoSaldo[] {
  const pontos = rows
    .filter((r): r is { entry: { date: string }; after: number } => r.after !== null && Number.isSafeInteger(r.after))
    .map((r) => ({ date: r.entry.date, cents: r.after }));
  // As linhas do extrato vêm do mais novo para o mais antigo.
  pontos.reverse();
  // Vários movimentos no mesmo dia: vale o último saldo do dia.
  const porDia: PontoSaldo[] = [];
  for (const p of pontos) {
    if (porDia.at(-1)?.date === p.date) porDia[porDia.length - 1] = p;
    else porDia.push(p);
  }
  return porDia;
}

export type LinhaDesenhada = { d: string; area: string; x: number[]; y: number[]; min: number; max: number };

/** Converte a série em um caminho SVG suave (largura x altura, com margem). Retorna null se houver menos de 2 pontos. */
export function caminhoLinha(pontos: PontoSaldo[], largura: number, altura: number, margem = 8): LinhaDesenhada | null {
  if (pontos.length < 2) return null;
  const valores = pontos.map((p) => p.cents);
  const min = Math.min(...valores), max = Math.max(...valores);
  const faixa = max - min || 1;
  const w = largura - margem * 2, h = altura - margem * 2;
  const x = pontos.map((_, i) => margem + (w * i) / (pontos.length - 1));
  const y = valores.map((v) => margem + h - (h * (v - min)) / faixa);
  let d = `M${x[0].toFixed(1)},${y[0].toFixed(1)}`;
  for (let i = 1; i < x.length; i++) {
    const c = (x[i] - x[i - 1]) * 0.45;
    d += ` C${(x[i - 1] + c).toFixed(1)},${y[i - 1].toFixed(1)} ${(x[i] - c).toFixed(1)},${y[i].toFixed(1)} ${x[i].toFixed(1)},${y[i].toFixed(1)}`;
  }
  const area = `${d} L${x.at(-1)!.toFixed(1)},${altura - margem} L${x[0].toFixed(1)},${altura - margem} Z`;
  return { d, area, x, y, min, max };
}

/** Parte de entradas na soma de entradas e saídas, de 0 a 100 (para a barra em pílula). */
export function parteEntradas(entrou: number, saiu: number): number {
  const total = entrou + saiu;
  return total > 0 ? Math.round((entrou / total) * 100) : 0;
}
