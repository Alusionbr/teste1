/** Contas de enquadramento, volume e tamanho-alvo de mídia. Puro e testado. */
import { UserError } from "./errors.ts";
import { fitMediaWithinLongEdge } from "./media-dimensions.ts";

export type Rotation = 0 | 90 | 180 | 270;
export type FramingMode = "cover" | "contain";
export type VideoFraming = {
  rotate: Rotation;
  /** Largura ÷ altura; sem valor, mantém a proporção original. */
  aspect?: number;
  mode: FramingMode;
  /** Ponto focal de 0 (esquerda/topo) a 1 (direita/base), usado no Preencher. */
  focal: number;
  maxEdge: number;
};
export type VideoPlan = {
  width: number;
  height: number;
  fit: "contain" | "fill";
  crop?: { left: number; top: number; width: number; height: number };
};

export function planVideoFrame(sourceWidth: number, sourceHeight: number, framing: VideoFraming): VideoPlan {
  const swap = framing.rotate === 90 || framing.rotate === 270;
  const width = swap ? sourceHeight : sourceWidth;
  const height = swap ? sourceWidth : sourceHeight;
  if (!framing.aspect) return { ...fitMediaWithinLongEdge(width, height, framing.maxEdge), fit: "contain" };

  const wider = width / height > framing.aspect;
  if (framing.mode === "contain") {
    const boxWidth = wider ? width : height * framing.aspect;
    const boxHeight = wider ? width / framing.aspect : height;
    return { ...fitMediaWithinLongEdge(boxWidth, boxHeight, framing.maxEdge), fit: "contain" };
  }
  const cropWidth = Math.max(2, Math.round(wider ? height * framing.aspect : width));
  const cropHeight = Math.max(2, Math.round(wider ? height : width / framing.aspect));
  const focal = Math.min(1, Math.max(0, framing.focal));
  return {
    ...fitMediaWithinLongEdge(cropWidth, cropHeight, framing.maxEdge),
    fit: "fill",
    crop: {
      left: Math.round((width - cropWidth) * focal),
      top: Math.round((height - cropHeight) * focal),
      width: cropWidth,
      height: cropHeight,
    },
  };
}

export type AudioEffects = { volume: number; fadeIn: number; fadeOut: number };

export function hasAudioEffects(effects: AudioEffects): boolean {
  return effects.volume !== 1 || effects.fadeIn > 0 || effects.fadeOut > 0;
}

/** Ganho em um instante do trecho JÁ cortado (0 = início do resultado). */
export function audioGainAt(time: number, duration: number, effects: AudioEffects): number {
  const fadeIn = effects.fadeIn > 0 ? Math.min(1, Math.max(0, time / effects.fadeIn)) : 1;
  const fadeOut = effects.fadeOut > 0 ? Math.min(1, Math.max(0, (duration - time) / effects.fadeOut)) : 1;
  return effects.volume * Math.min(fadeIn, fadeOut);
}

export type BitratePlan = { video: number; audio: number; maxEdge: number };

const MIN_VIDEO_BITRATE = 120_000;

/**
 * Divide o tamanho pedido entre vídeo e áudio, com folga para o contêiner.
 * `sourceBitrate` é a média do original: gastar mais que isso só engorda o
 * arquivo, sem recuperar qualidade.
 */
export function planBitrate(targetBytes: number, seconds: number, hasAudio: boolean, sourceBitrate = Infinity): BitratePlan {
  const total = Math.min((targetBytes * 8 * 0.93) / Math.max(seconds, 0.1), Math.max(sourceBitrate, 300_000));
  const audio = hasAudio ? (total < 700_000 ? 64_000 : 128_000) : 0;
  const video = Math.min(20_000_000, Math.floor(total - audio));
  if (video < MIN_VIDEO_BITRATE) {
    throw new UserError("Esse tamanho é pequeno demais para a duração do vídeo. Corte um trecho menor ou aumente o tamanho máximo.");
  }
  // Pouco bitrate em muita resolução vira quadriculado: reduz a dimensão antes.
  const maxEdge = video < 500_000 ? 640 : video < 1_200_000 ? 854 : video < 3_000_000 ? 1280 : video < 8_000_000 ? 1920 : 3840;
  return { video, audio, maxEdge };
}

/** 83.5 → "1:23.5", o formato que `parseTimecode` lê de volta. */
export function formatTimecode(seconds: number): string {
  const total = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 100) / 100);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = (total % 60).toFixed(2).replace(/\.?0+$/, "") || "0";
  const [whole, fraction] = rest.split(".");
  const padded = `${whole.padStart(2, "0")}${fraction ? `.${fraction}` : ""}`;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${padded}` : `${minutes}:${padded}`;
}
