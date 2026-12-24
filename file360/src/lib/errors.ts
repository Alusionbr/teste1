/** Erro escrito para quem usa o app: a mensagem pode ir direto para a tela. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

// Mensagens técnicas (em inglês) das bibliotecas e do navegador que têm uma
// explicação útil. O resto vira o texto padrão da operação.
const KNOWN: ReadonlyArray<[RegExp, string]> = [
  [/could not be decoded|image source|InvalidStateError.*image/i, "O arquivo não é uma imagem válida ou está corrompido."],
  [/no pdf header|failed to parse pdf|invalid pdf/i, "O arquivo não é um PDF válido ou está corrompido."],
  [/invalid password/i, "Senha incorreta."],
  [/encrypted/i, "O arquivo está protegido por senha."],
  [/end of central directory|zip format|central directory|local file header|invalid signature|incorrect header check/i, "O arquivo compactado está corrompido ou não é um ZIP/GZIP válido."],
  [/unsupported or unrecognizable format|unrecognizable/i, "O formato deste arquivo de mídia não é reconhecido."],
  [/quota|no space/i, "O navegador ficou sem espaço livre para concluir. Libere espaço e tente de novo."],
  [/out of memory|allocation failed|array buffer allocation/i, "Faltou memória neste aparelho. Tente um arquivo menor ou feche outras abas."],
  [/requested file could not be read|NotReadableError|NotFoundError/i, "O arquivo original mudou ou não está mais acessível. Selecione-o de novo."],
];

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof Error || error instanceof DOMException) {
    const technical = `${error.name}: ${error.message}`;
    const known = KNOWN.find(([pattern]) => pattern.test(technical));
    if (known) return known[1];
  }
  return fallback;
}
