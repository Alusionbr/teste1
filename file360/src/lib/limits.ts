/**
 * Limites por aparelho. Existem para a aba não ser fechada por falta de
 * memória, então o que importa é COMO cada operação usa o arquivo:
 *
 * - vídeo, áudio, ZIP e GZIP são lidos e gravados em partes: limite alto;
 * - imagem ocupa 4 bytes por pixel depois de aberta: o que pesa é a dimensão;
 * - PDF fica inteiro na memória, mais de uma vez: limite mais baixo.
 */
const MB = 1024 * 1024;
const GB = 1024 * MB;

export type DeviceProfile = "compact" | "roomy";

export type Limits = {
  imageBytes: number;
  /** Maior foto que pode ser aberta. */
  imagePixels: number;
  /** Maior imagem que pode ser gravada; acima disso o resultado é reduzido. */
  outputPixels: number;
  heicBytes: number;
  batchCount: number;
  batchBytes: number;
  batchOutputBytes: number;
  pdfBytes: number;
  pdfPages: number;
  pdfImagePages: number;
  pdfOutputBytes: number;
  mediaBytes: number;
  mediaSeconds: number;
  /** Resultado de mídia quando não há disco temporário e tudo fica na memória. */
  mediaMemoryBytes: number;
  gifSeconds: number;
  gifOutputBytes: number;
  archiveBytes: number;
  archiveEntries: number;
  extractedBytes: number;
};

const PROFILES: Record<DeviceProfile, Limits> = {
  // Celular, tablet ou computador com até 4 GB de memória.
  compact: {
    imageBytes: 80 * MB,
    imagePixels: 50_000_000,
    outputPixels: 24_000_000,
    heicBytes: 40 * MB,
    batchCount: 200,
    batchBytes: 500 * MB,
    batchOutputBytes: 300 * MB,
    pdfBytes: 80 * MB,
    pdfPages: 300,
    pdfImagePages: 60,
    pdfOutputBytes: 150 * MB,
    mediaBytes: 2 * GB,
    mediaSeconds: 60 * 60,
    mediaMemoryBytes: 150 * MB,
    gifSeconds: 15,
    gifOutputBytes: 60 * MB,
    archiveBytes: 500 * MB,
    archiveEntries: 1000,
    extractedBytes: 1 * GB,
  },
  roomy: {
    imageBytes: 200 * MB,
    imagePixels: 120_000_000,
    outputPixels: 120_000_000,
    heicBytes: 80 * MB,
    batchCount: 500,
    batchBytes: 2 * GB,
    batchOutputBytes: 1 * GB,
    pdfBytes: 300 * MB,
    pdfPages: 1000,
    pdfImagePages: 200,
    pdfOutputBytes: 500 * MB,
    mediaBytes: 4 * GB,
    mediaSeconds: 3 * 60 * 60,
    mediaMemoryBytes: 500 * MB,
    gifSeconds: 30,
    gifOutputBytes: 200 * MB,
    archiveBytes: 2 * GB,
    archiveEntries: 3000,
    extractedBytes: 4 * GB,
  },
};

/** O Safari do iPhone e do iPad grava uma tela em branco acima disto. */
const IOS_CANVAS_PIXELS = 16_777_216;

export type DeviceInfo = {
  userAgent: string;
  maxTouchPoints?: number;
  deviceMemory?: number;
  userAgentData?: { mobile?: boolean };
};

export function isIos(device: DeviceInfo): boolean {
  // O iPad se apresenta como Mac; só a tela de toque o denuncia.
  return /iPhone|iPad|iPod/.test(device.userAgent) || (/Macintosh/.test(device.userAgent) && (device.maxTouchPoints ?? 0) > 1);
}

export function profileFor(device: DeviceInfo): DeviceProfile {
  if (isIos(device) || device.userAgentData?.mobile || /Android|Mobile/i.test(device.userAgent)) return "compact";
  return device.deviceMemory !== undefined && device.deviceMemory <= 4 ? "compact" : "roomy";
}

export function limitsFor(device: DeviceInfo): Limits {
  const limits = PROFILES[profileFor(device)];
  return isIos(device) ? { ...limits, outputPixels: IOS_CANVAS_PIXELS } : limits;
}

let current: Limits | undefined;
export function getLimits(): Limits {
  if (typeof navigator === "undefined") return PROFILES.compact;
  current ??= limitsFor(navigator as DeviceInfo);
  return current;
}

/** "500 MB", "2 GB", "1,5 GB": para textos de limite, sem casas à toa. */
export function formatLimit(bytes: number): string {
  if (bytes >= GB) return `${String(Math.floor((bytes / GB) * 10) / 10).replace(".", ",")} GB`;
  return `${Math.floor(bytes / MB)} MB`;
}

export function formatMinutes(seconds: number): string {
  return seconds >= 3600 && seconds % 3600 === 0 ? `${seconds / 3600} h` : `${Math.floor(seconds / 60)} min`;
}

export type OutputBudget = { bytes: number; toDisk: boolean };

const MIN_DISK_BUDGET = 200 * MB;

/** Quanto o resultado de uma mídia pode ocupar, conforme o espaço livre real. */
export function mediaOutputBudget(limits: Limits, freeBytes: number): OutputBudget {
  const disk = Math.min(limits.mediaBytes, Math.floor(freeBytes * 0.9));
  return disk >= MIN_DISK_BUDGET ? { bytes: disk, toDisk: true } : { bytes: limits.mediaMemoryBytes, toDisk: false };
}
