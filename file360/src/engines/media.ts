import { artifactFromBlob } from "@/src/lib/download";
import { baseName, formatDuration, LIMITS, safeFilename } from "@/src/lib/files";
import { UserError } from "@/src/lib/errors";
import { audioGainAt, hasAudioEffects, planBitrate, planVideoFrame, type AudioEffects, type VideoFraming } from "@/src/lib/media-tools";
import { gifInputBytesForStorage, mediaLimitsForOutput, mediaLimitsForStorage } from "@/src/lib/media-limits";
import { canUseExpandedMediaStorage, createTemporaryOutput, type TemporaryOutput } from "@/src/lib/opfs";
import type { Artifact, ProgressUpdate } from "@/src/types";

export type MediaFormat = "mp4" | "webm" | "mp3" | "wav" | "m4a" | "gif";

export type MediaInfo = {
  duration: number;
  width?: number;
  height?: number;
  frameRate?: number;
  audioChannels?: number;
  sampleRate?: number;
  hasVideo: boolean;
  hasAudio: boolean;
  canDecodeVideo: boolean;
  canDecodeAudio: boolean;
  expandedStorage: boolean;
  maxBytes: number;
  maxSeconds: number;
};

export type MediaOptions = {
  format: MediaFormat;
  start: number;
  end: number;
  maxWidth: number;
  quality: "high" | "medium" | "low";
  removeAudio: boolean;
  /** Tamanho máximo do vídeo; substitui a escolha de qualidade. */
  targetBytes?: number;
  framing?: Omit<VideoFraming, "maxEdge">;
  flip?: boolean;
  audio?: AudioEffects;
  gifFps?: number;
  gifColors?: number;
};

const NO_FRAMING: Omit<VideoFraming, "maxEdge"> = { rotate: 0, mode: "cover", focal: 0.5 };

type Media = typeof import("mediabunny");
type AudioCodecChoice = "aac" | "opus" | "mp3";

/**
 * Garante um codificador para o áudio pedido. Firefox e alguns Chromium não
 * gravam AAC, e quase nenhum navegador grava MP3: nesses casos carrega o
 * codificador em WebAssembly. Sem isso o vídeo saía mudo.
 */
async function ensureAudioEncoder(media: Media, codec: AudioCodecChoice): Promise<void> {
  if (await media.canEncodeAudio(codec)) return;
  if (codec === "mp3") (await import("@mediabunny/mp3-encoder")).registerMp3Encoder();
  else if (codec === "aac") (await import("@mediabunny/aac-encoder")).registerAacEncoder();
}

/** Volume e fades aplicados amostra a amostra, no tempo do trecho cortado. */
function audioProcessor(media: Media, duration: number, effects: AudioEffects) {
  return (sample: import("mediabunny").AudioSample) => {
    const { numberOfFrames, numberOfChannels, sampleRate, timestamp } = sample;
    const data = new Float32Array(numberOfFrames * numberOfChannels);
    sample.copyTo(data, { planeIndex: 0, format: "f32" });
    for (let frame = 0; frame < numberOfFrames; frame += 1) {
      const gain = audioGainAt(timestamp + frame / sampleRate, duration, effects);
      for (let channel = 0; channel < numberOfChannels; channel += 1) {
        const position = frame * numberOfChannels + channel;
        data[position] = Math.max(-1, Math.min(1, data[position] * gain));
      }
    }
    return new media.AudioSample({ data, format: "f32", numberOfChannels, sampleRate, timestamp });
  };
}

async function openInput(file: File) {
  const media = await import("mediabunny");
  const input = new media.Input({ source: new media.BlobSource(file), formats: media.ALL_FORMATS });
  return { media, input };
}

export async function inspectMedia(file: File): Promise<MediaInfo> {
  const expandedStorage = await canUseExpandedMediaStorage(LIMITS.mediaExtendedBytes);
  const limits = mediaLimitsForStorage(expandedStorage);
  if (file.size > limits.bytes) throw new UserError(`A mídia excede o limite local de ${Math.round(limits.bytes / 1024 / 1024)} MB deste navegador.`);
  const { input } = await openInput(file);
  try {
    const duration = await input.computeDuration();
    if (duration > limits.seconds) throw new UserError(`A mídia excede o limite local de ${Math.round(limits.seconds / 60)} minutos deste navegador.`);
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    const [width, height, metrics, audioChannels, sampleRate, canDecodeVideo, canDecodeAudio] = await Promise.all([
      video?.getDisplayWidth(),
      video?.getDisplayHeight(),
      video?.computeFrameRateMetrics(),
      audio?.getNumberOfChannels(),
      audio?.getSampleRate(),
      video ? video.canDecode() : Promise.resolve(false),
      audio ? audio.canDecode() : Promise.resolve(false),
    ]);
    return {
      duration,
      width,
      height,
      frameRate: metrics?.bestGuessFrameRate,
      audioChannels,
      sampleRate,
      hasVideo: Boolean(video),
      hasAudio: Boolean(audio),
      canDecodeVideo,
      canDecodeAudio,
      expandedStorage,
      maxBytes: limits.bytes,
      maxSeconds: limits.seconds,
    };
  } finally {
    input.dispose();
  }
}

/** O CanvasSink troca a rotação do arquivo pela pedida; aqui as duas se somam. */
async function sinkTransform(track: import("mediabunny").InputVideoTrack, rotate: number, flip = false) {
  const [rotation, flipped] = await Promise.all([track.getRotation(), track.getFlip()]);
  // Girar uma imagem já espelhada inverte o sentido do giro.
  const total = (rotation + (flipped ? -rotate : rotate) + 360) % 360;
  return { rotation: total as 0 | 90 | 180 | 270, flip: flipped !== flip };
}

/** Salva um quadro do vídeo como imagem, já com giro e enquadramento. */
export async function captureFrame(file: File, time: number, format: "jpeg" | "png", framing = NO_FRAMING, flip = false): Promise<Artifact> {
  const { media, input } = await openInput(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new UserError("Este arquivo não possui uma faixa de vídeo.");
    if (!(await track.canDecode())) throw new UserError("O navegador não consegue decodificar este vídeo.");
    const [width, height, transform, first] = await Promise.all([
      track.getDisplayWidth(), track.getDisplayHeight(), sinkTransform(track, framing.rotate, flip), track.getFirstTimestamp(),
    ]);
    const plan = planVideoFrame(width, height, { ...framing, maxEdge: 3840 });
    const sink = new media.CanvasSink(track, { ...plan, ...transform, alpha: false });
    const wrapped = await sink.getCanvas(Math.max(first, time));
    if (!wrapped) throw new UserError("Não há imagem nesse instante do vídeo.");
    const source = wrapped.canvas;
    const mime = `image/${format}`;
    const blob = source instanceof HTMLCanvasElement
      ? await new Promise<Blob | null>((resolve) => source.toBlob(resolve, mime, 0.93))
      : await source.convertToBlob({ type: mime, quality: 0.93 });
    if (!blob) throw new UserError("O navegador não conseguiu salvar esse quadro.");
    const stamp = formatDuration(wrapped.timestamp).replaceAll(":", "-");
    return artifactFromBlob(`${safeFilename(baseName(file.name))}-quadro-${stamp}.${format === "jpeg" ? "jpg" : "png"}`, blob, `${plan.width} × ${plan.height} · em ${formatDuration(wrapped.timestamp)}`);
  } finally {
    input.dispose();
  }
}

async function convertVideoToGif(
  file: File,
  options: MediaOptions,
  signal: AbortSignal,
  onProgress: (update: ProgressUpdate) => void,
): Promise<Artifact> {
  const gifInputBytes = gifInputBytesForStorage(await canUseExpandedMediaStorage(LIMITS.mediaExtendedBytes));
  if (file.size > gifInputBytes) throw new UserError(`Para GIF, este navegador aceita vídeos de até ${Math.round(gifInputBytes / 1024 / 1024)} MB.`);
  const { media, input } = await openInput(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new UserError("Este arquivo não possui uma faixa de vídeo.");
    if (!(await track.canDecode())) throw new UserError("O navegador não consegue decodificar o vídeo para criar o GIF.");
    const duration = await input.computeDuration();
    const start = Math.max(0, options.start || 0);
    const end = Math.min(duration, options.end > 0 ? options.end : duration);
    if (start >= end) throw new UserError("O início precisa ser anterior ao fim.");
    if (end - start > LIMITS.gifSeconds) throw new UserError(`O GIF aceita trechos de até ${LIMITS.gifSeconds} segundos.`);

    const fps = Math.max(4, Math.min(12, Math.round(options.gifFps ?? 8)));
    const colors = Math.max(32, Math.min(256, Math.round(options.gifColors ?? 128)));
    const [sourceWidth, sourceHeight] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
    const framing = options.framing ?? NO_FRAMING;
    const plan = planVideoFrame(sourceWidth, sourceHeight, { ...framing, maxEdge: Math.min(options.maxWidth || 480, 720) });
    const dimensions = { width: plan.width, height: plan.height };
    const transform = await sinkTransform(track, framing.rotate, options.flip);
    const frameCount = Math.max(1, Math.ceil((end - start) * fps));
    const timestamps = Array.from({ length: frameCount }, (_, index) => Math.min(end - 0.001, start + index / fps));
    const sink = new media.CanvasSink(track, { ...plan, ...transform, poolSize: 2, alpha: false });
    const gifModule = await import("gifenc");
    // gifenc exposes named ESM exports in browsers and a CommonJS object in Node.
    // Normalize both shapes because Next resolves a different entry for each target.
    const commonJsApi = typeof gifModule.default === "object" ? gifModule.default : undefined;
    const GIFEncoder = gifModule.GIFEncoder ?? commonJsApi?.GIFEncoder ?? gifModule.default;
    const quantize = gifModule.quantize ?? commonJsApi?.quantize;
    const applyPalette = gifModule.applyPalette ?? commonJsApi?.applyPalette;
    if (typeof GIFEncoder !== "function" || typeof quantize !== "function" || typeof applyPalette !== "function") {
      throw new UserError("O codificador de GIF não pôde ser carregado neste navegador.");
    }
    const gif = GIFEncoder({ initialCapacity: Math.min(LIMITS.gifOutputBytes, dimensions.width * dimensions.height) });
    let completed = 0;

    for await (const wrapped of sink.canvasesAtTimestamps(timestamps)) {
      if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      if (!wrapped) continue;
      const context = wrapped.canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new UserError("O navegador não conseguiu ler os frames do vídeo.");
      const rgba = context.getImageData(0, 0, dimensions.width, dimensions.height).data;
      const palette = quantize(rgba, colors, { format: "rgb444" });
      const indexed = applyPalette(rgba, palette, "rgb444");
      gif.writeFrame(indexed, dimensions.width, dimensions.height, {
        palette,
        delay: Math.round(1000 / fps),
        repeat: 0,
      });
      completed += 1;
      if (gif.bytesView().byteLength > LIMITS.gifOutputBytes) throw new UserError("O GIF ultrapassou o limite local de 50 MB. Reduza duração, tamanho ou FPS.");
      onProgress({ value: completed / frameCount, label: `Criando GIF · frame ${completed} de ${frameCount}` });
      if (completed % 2 === 0) await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    if (!completed) throw new UserError("Nenhum frame pôde ser extraído desse trecho.");
    gif.finish();
    const bytes = gif.bytes();
    if (bytes.byteLength > LIMITS.gifOutputBytes) throw new UserError("O GIF ultrapassou o limite local de 50 MB. Reduza duração, tamanho ou FPS.");
    const blob = new Blob([bytes], { type: "image/gif" });
    return artifactFromBlob(
      `${safeFilename(baseName(file.name))}.gif`,
      blob,
      `${formatDuration(end - start)} · ${dimensions.width} × ${dimensions.height} · ${fps} FPS`,
    );
  } finally {
    input.dispose();
  }
}

export async function getMediaCapabilities(): Promise<{ video: string[]; audio: string[] }> {
  const media = await import("mediabunny");
  const [video, audio] = await Promise.all([
    media.getEncodableVideoCodecs(["avc", "vp9", "vp8", "av1"]),
    media.getEncodableAudioCodecs(["aac", "opus", "mp3", "pcm-s16"]),
  ]);
  return { video, audio };
}

export async function convertMedia(
  file: File,
  options: MediaOptions,
  signal: AbortSignal,
  onProgress: (update: ProgressUpdate) => void,
): Promise<Artifact> {
  if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
  if (options.format === "gif") return convertVideoToGif(file, options, signal, onProgress);
  const expandedStorage = await canUseExpandedMediaStorage(LIMITS.mediaExtendedBytes);
  const limits = mediaLimitsForStorage(expandedStorage);
  if (file.size > limits.bytes) throw new UserError(`A mídia excede o limite local de ${Math.round(limits.bytes / 1024 / 1024)} MB deste navegador.`);
  const { media, input } = await openInput(file);
  let conversion: import("mediabunny").Conversion | undefined;
  let temporary: TemporaryOutput | undefined;
  let keepTemporary = false;
  try {
    const duration = await input.computeDuration();
    if (duration > limits.seconds) throw new UserError(`A mídia excede o limite local de ${Math.round(limits.seconds / 60)} minutos deste navegador.`);
    if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
    const start = Math.max(0, options.start || 0);
    const end = Math.min(duration, options.end > 0 ? options.end : duration);
    if (start >= end) throw new UserError("O início precisa ser anterior ao fim.");

    let format;
    let mime: string;
    let video: Parameters<typeof media.Conversion.init>[0]["video"];
    let audio: Parameters<typeof media.Conversion.init>[0]["audio"];
    let videoQuality = new media.Quality(options.quality);
    let audioQuality = videoQuality;
    const primaryVideo = await input.getPrimaryVideoTrack();
    const primaryAudio = await input.getPrimaryAudioTrack();
    const isVideoOutput = options.format === "mp4" || options.format === "webm";
    if (isVideoOutput && !primaryVideo) throw new UserError("Este arquivo não possui uma faixa de vídeo.");
    if (!isVideoOutput && !primaryAudio) throw new UserError("Este vídeo não tem som para extrair.");
    const keepsAudio = Boolean(primaryAudio) && !options.removeAudio;
    let plan: ReturnType<typeof planVideoFrame> | undefined;
    if (primaryVideo && isVideoOutput) {
      let maxEdge = options.maxWidth || 3840;
      if (options.targetBytes) {
        const bitrate = planBitrate(options.targetBytes, end - start, keepsAudio, (file.size * 8) / duration);
        videoQuality = new media.Quality({ bitrate: bitrate.video });
        audioQuality = new media.Quality({ bitrate: bitrate.audio || 64_000 });
        maxEdge = Math.min(maxEdge, bitrate.maxEdge);
      }
      const [sourceWidth, sourceHeight] = await Promise.all([primaryVideo.getDisplayWidth(), primaryVideo.getDisplayHeight()]);
      plan = planVideoFrame(sourceWidth, sourceHeight, { ...(options.framing ?? NO_FRAMING), maxEdge });
    }
    // O giro vai aplicado nos quadros: nem todo player respeita o metadado.
    const picture = { quality: videoQuality, ...plan, rotate: options.framing?.rotate ?? 0, flip: options.flip ?? false, allowTransformationMetadata: false } as const;
    const effects = options.audio && hasAudioEffects(options.audio) ? { process: audioProcessor(media, end - start, options.audio) } : {};
    if (keepsAudio && options.format !== "wav") {
      await ensureAudioEncoder(media, options.format === "mp3" ? "mp3" : options.format === "webm" ? "opus" : "aac");
    }

    const extension = options.format;
    if (expandedStorage) {
      try {
        temporary = await createTemporaryOutput(extension, limits.bytes);
      } catch {
        // A estimativa de espaço pode ficar desatualizada entre a inspeção e a
        // criação do arquivo. O perfil básico abaixo continua seguro em memória.
        temporary = undefined;
      }
    }
    const streaming = Boolean(temporary);
    const outputLimits = mediaLimitsForOutput(expandedStorage, streaming);
    if (file.size > outputLimits.bytes || duration > outputLimits.seconds) {
      throw new UserError(`O armazenamento temporário ampliado não ficou disponível. Neste modo, use mídia de até ${Math.round(outputLimits.bytes / 1024 / 1024)} MB e ${Math.round(outputLimits.seconds / 60)} minutos.`);
    }

    switch (options.format) {
      case "mp4":
        format = new media.Mp4OutputFormat({ fastStart: streaming ? false : "in-memory" });
        mime = "video/mp4";
        video = { codec: "avc", ...picture };
        audio = options.removeAudio ? { discard: true } : { codec: "aac", quality: audioQuality, ...effects };
        break;
      case "webm":
        format = new media.WebMOutputFormat();
        mime = "video/webm";
        video = { codec: "vp9", ...picture };
        audio = options.removeAudio ? { discard: true } : { codec: "opus", quality: audioQuality, ...effects };
        break;
      case "mp3": {
        format = new media.Mp3OutputFormat();
        mime = "audio/mpeg";
        video = { discard: true };
        audio = { codec: "mp3", quality: audioQuality, forceTranscode: true, ...effects };
        break;
      }
      case "wav":
        format = new media.WavOutputFormat();
        mime = "audio/wav";
        video = { discard: true };
        audio = { codec: "pcm-s16", sampleFormat: "s16", forceTranscode: true, ...effects };
        break;
      case "m4a":
        format = new media.Mp4OutputFormat({ fastStart: streaming ? false : "in-memory" });
        mime = "audio/mp4";
        video = { discard: true };
        audio = { codec: "aac", quality: audioQuality, forceTranscode: true, ...effects };
        break;
    }

    const target = temporary
      ? new media.StreamTarget(temporary.writable as WritableStream<import("mediabunny").StreamTargetChunk>, { chunked: true, chunkSize: 1024 * 1024 })
      : new media.BufferTarget();
    const output = new media.Output({ format, target });
    if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
    conversion = await media.Conversion.init({
      input,
      output,
      tracks: "all",
      video: (track) => track === primaryVideo ? video : { discard: true },
      audio: (track) => {
        if (options.removeAudio) return { discard: true };
        return track === primaryAudio ? audio : { discard: true };
      },
      trim: { start, end },
      copy: false,
      tags: {},
      showWarnings: false,
    });
    if (signal.aborted) {
      await conversion.cancel();
      throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
    }
    // Faixa principal descartada pelo motor = resultado mudo ou sem imagem. Melhor
    // parar e explicar do que entregar um arquivo estragado como se desse certo.
    const lost = conversion.discardedTracks.filter(({ track, reason }) => reason !== "discarded_by_user" && (track === primaryVideo || track === primaryAudio));
    if (keepsAudio && lost.some(({ track }) => track === primaryAudio)) {
      throw new UserError("Este navegador não consegue converter o som deste arquivo para esse formato. Tente outro formato ou marque “Remover áudio”.");
    }
    if (!conversion.isValid || lost.some(({ track }) => isVideoOutput && track === primaryVideo)) {
      throw new UserError("Este navegador não consegue gravar esse formato a partir deste arquivo. Tente outra saída, como WebM ou MP3.");
    }
    conversion.onProgress = (value: number) => onProgress({ value, label: `Processando ${Math.round(value * 100)}%` });
    const abort = () => void conversion?.cancel().catch(() => undefined);
    signal.addEventListener("abort", abort, { once: true });
    try {
      await conversion.execute();
    } catch (error) {
      if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
    }
    if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
    const blob = temporary
      ? await temporary.getFile()
      : target instanceof media.BufferTarget && target.buffer
        ? new Blob([target.buffer], { type: mime })
        : null;
    if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
    if (!blob) throw new UserError("A conversão terminou sem gerar um arquivo.");
    if (blob.size > outputLimits.bytes) throw new UserError(`O resultado excedeu o limite local de ${Math.round(outputLimits.bytes / 1024 / 1024)} MB.`);
    const extraAudio = conversion.discardedTracks.filter(({ track }) => track.type === "audio" && track !== primaryAudio).length;
    const detail = [
      formatDuration(end - start),
      plan && `${plan.width} × ${plan.height}`,
      isVideoOutput && (!primaryAudio ? "vídeo sem som" : options.removeAudio ? "áudio removido" : "com áudio"),
      keepsAudio && extraAudio > 0 && `só a faixa de áudio principal (${extraAudio} a menos)`,
      options.targetBytes && isVideoOutput && blob.size > options.targetBytes && "passou um pouco do tamanho pedido",
    ].filter(Boolean).join(" · ");
    if (signal.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
    keepTemporary = Boolean(temporary);
    return { ...artifactFromBlob(`${safeFilename(baseName(file.name))}.${extension}`, blob, detail, temporary?.cleanup), inputBytes: file.size };
  } finally {
    if (temporary && !keepTemporary) await temporary.cleanup();
    input.dispose();
  }
}
