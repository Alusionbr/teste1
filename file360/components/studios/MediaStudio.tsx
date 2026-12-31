"use client";

import { useEffect, useRef, useState } from "react";
import { ProgressPanel } from "@/components/ProgressPanel";
import { ResultPanel } from "@/components/ResultPanel";
import { useObjectUrl } from "@/components/useObjectUrl";
import { ASPECTS, aspectValue } from "@/src/config/aspects";
import type { ToolActionConfig } from "@/src/config/tool-actions";
import { captureFrame, convertMedia, inspectMedia, type MediaFormat, type MediaInfo } from "@/src/engines/media";
import { friendlyError, isAbort } from "@/src/lib/errors";
import { formatBytes, formatDuration, isVideoFile } from "@/src/lib/files";
import { formatLimit, formatMinutes, getLimits } from "@/src/lib/limits";
import { formatTimecode, planVideoFrame, type FramingMode, type Rotation } from "@/src/lib/media-tools";
import { parseTimecode } from "@/src/lib/ranges";
import type { Artifact, ProgressUpdate } from "@/src/types";

const FORMATS: MediaFormat[] = ["mp4", "webm", "gif", "mp3", "m4a", "wav"];
const TARGETS_MB = [8, 16, 25, 50, 100];
// Trecho sugerido: GIF longo fica enorme. O máximo está em `gifSeconds`.
const GIF_START_SECONDS = 12;
const MB = 1024 * 1024;

/** Aceita "83", "1:23" ou "1:23.5" e só confirma ao sair do campo. */
function TimeField({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (seconds: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    try {
      onChange(Math.min(max, parseTimecode(draft.replace(",", "."))));
    } catch {
      // Texto inválido: volta ao último tempo bom.
    }
    setDraft(null);
  };
  return <label className="field"><span>{label}</span><input inputMode="decimal" value={draft ?? formatTimecode(value)} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") commit(); }} /></label>;
}

export function MediaStudio({ file, config, onReset }: { file: File; config: ToolActionConfig; onReset: () => void }) {
  const wanted = FORMATS.find((item) => item === config.format);
  const looksVideo = isVideoFile(file);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [format, setFormat] = useState<MediaFormat>(wanted ?? (looksVideo ? "mp4" : "mp3"));
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [maxWidth, setMaxWidth] = useState(1920);
  const [quality, setQuality] = useState<"high" | "medium" | "low">("medium");
  const [target, setTarget] = useState(config.operation === "compress" ? "half" : config.targetKb ? String(config.targetKb / 1024) : "");
  const [customTarget, setCustomTarget] = useState("10");
  const [removeAudio, setRemoveAudio] = useState(config.removeAudio ?? false);
  const [aspect, setAspect] = useState(config.aspect ?? "original");
  const [framingMode, setFramingMode] = useState<FramingMode>("cover");
  const [focal, setFocal] = useState(50);
  const [rotate, setRotate] = useState<Rotation>(0);
  const [flip, setFlip] = useState(false);
  const [volume, setVolume] = useState(config.operation === "volume" ? 150 : 100);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const [gifMaxEdge, setGifMaxEdge] = useState(480);
  const [gifFps, setGifFps] = useState(8);
  const [gifColors, setGifColors] = useState(128);
  const [artifact, setArtifact] = useState<Artifact | null>(null);
  const [progress, setProgress] = useState<ProgressUpdate | null>(null);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    let current = true;
    inspectMedia(file)
      .then((value) => {
        if (!current) return;
        setInfo(value);
        setEnd(Math.floor(Math.min(value.duration, wanted === "gif" ? GIF_START_SECONDS : value.duration) * 100) / 100);
        if (!value.hasVideo) setFormat((previous) => (previous === "mp4" || previous === "webm" || previous === "gif" ? "mp3" : previous));
      })
      .catch((reason) => { if (current) setError(friendlyError(reason, "Não foi possível abrir este arquivo de mídia.")); });
    return () => { current = false; controller.current?.abort(); };
  }, [file, wanted]);

  if (artifact) return <ResultPanel artifacts={[artifact]} onAdjust={() => setArtifact(null)} onReset={onReset} />;

  const duration = info?.duration ?? 1;
  const isVideo = format === "mp4" || format === "webm";
  const showsPicture = isVideo || format === "gif";
  const framing = { rotate, aspect: aspectValue(aspect), mode: framingMode, focal: focal / 100 };
  const plan = info?.width && info.height ? planVideoFrame(info.width, info.height, { ...framing, maxEdge: format === "gif" ? gifMaxEdge : maxWidth }) : null;
  const targetMb = target === "custom" ? Number(customTarget) || 0 : target === "half" ? file.size / 2 / MB : Number(target);
  const limitsSize = isVideo && target !== "";
  const keepsAudio = Boolean(info?.hasAudio) && format !== "gif" && !(isVideo && removeAudio);

  const selectFormat = (next: MediaFormat) => {
    setFormat(next);
    if (next === "gif" && end - start > getLimits().gifSeconds) setEnd(Math.min(duration, start + GIF_START_SECONDS));
  };
  const changeStart = (value: number) => setStart(Math.min(Math.max(0, value), Math.max(0, end - 0.05)));
  const changeEnd = (value: number) => setEnd(Math.min(duration, Math.max(value, start + 0.05)));

  const execute = async (task: (signal: AbortSignal) => Promise<Artifact>) => {
    const abort = new AbortController();
    controller.current = abort;
    setError("");
    setProgress({ value: null, label: "Carregando motor de mídia" });
    try {
      const result = await task(abort.signal);
      if (!abort.signal.aborted) setArtifact(result);
    } catch (reason) {
      if (!isAbort(reason)) setError(friendlyError(reason, "Não foi possível converter a mídia."));
    } finally {
      setProgress(null);
      controller.current = null;
    }
  };
  const run = () => execute((signal) => convertMedia(file, {
    format,
    start,
    end,
    maxWidth: format === "gif" ? gifMaxEdge : maxWidth,
    quality,
    removeAudio: isVideo && removeAudio,
    targetBytes: limitsSize ? targetMb * MB : undefined,
    framing,
    flip,
    audio: { volume: volume / 100, fadeIn, fadeOut },
    gifFps,
    gifColors,
  }, signal, setProgress));
  const saveFrame = (time: number) => execute(() => captureFrame(file, time, "jpeg", framing, flip));

  return (
    <section className="editor-grid">
      <div className="preview-column">
        <MediaPreview
          key={looksVideo || info?.hasVideo ? "video" : "audio"}
          file={file}
          video={info ? info.hasVideo : looksVideo}
          ratio={showsPicture && plan ? plan.width / plan.height : info?.width && info.height ? info.width / info.height : undefined}
          rotate={showsPicture ? rotate : 0}
          flip={showsPicture && flip}
          cover={framingMode === "cover"}
          focal={focal}
          canCapture={Boolean(info?.hasVideo && info.canDecodeVideo) && !progress}
          highlightCapture={config.operation === "frame"}
          onStart={changeStart}
          onEnd={changeEnd}
          onCapture={saveFrame}
        />
        {info && <div className="media-facts"><span>{formatDuration(info.duration)}</span>{info.width && <span>{info.width} × {info.height}</span>}<span>{formatBytes(file.size)}</span><span>{info.hasAudio ? "com som" : "sem som"}</span></div>}
      </div>

      <div className="controls-panel">
        <div className="control-heading"><div><p className="section-kicker">Vídeo e áudio</p><h3>{info ? "Escolha o resultado" : error ? "Arquivo com problema" : "Lendo arquivo…"}</h3></div>{info && <span>Até {formatLimit(info.maxBytes)} · {format === "gif" ? `trecho de ${getLimits().gifSeconds} s` : formatMinutes(info.maxSeconds)}</span>}</div>

        {info && <>
          <label className="field"><span>Formato de saída</span><select value={format} onChange={(event) => selectFormat(event.target.value as MediaFormat)}>
            {info.hasVideo && <><option value="mp4">MP4 — vídeo, aceito em todo lugar</option><option value="webm">WebM — vídeo para a web</option><option value="gif">GIF animado — trecho curto</option></>}
            {info.hasAudio && <><option value="mp3">MP3 — só o áudio</option><option value="m4a">M4A — áudio compacto</option><option value="wav">WAV — áudio sem compressão</option></>}
          </select></label>

          <div className="field-pair"><TimeField label="Início" value={start} max={duration} onChange={changeStart} /><TimeField label="Fim" value={end} max={duration} onChange={changeEnd} /></div>
          <div className="timeline" aria-hidden="true"><span style={{ left: `${(start / duration) * 100}%`, width: `${Math.max(1, ((end - start) / duration) * 100)}%` }} /></div>
          <div className="timeline-inputs">
            <label><span>Início</span><input type="range" min="0" max={duration} step="0.01" value={start} onChange={(event) => changeStart(Number(event.target.value))} /></label>
            <label><span>Fim</span><input type="range" min="0" max={duration} step="0.01" value={end} onChange={(event) => changeEnd(Number(event.target.value))} /></label>
          </div>
          <p className="capability-note">Trecho de {formatDuration(end - start)}{format === "gif" && end - start > getLimits().gifSeconds ? `. O GIF aceita até ${getLimits().gifSeconds} segundos.` : "."}</p>

          {showsPicture && <details className="more" open={config.aspect !== undefined}>
            <summary>Enquadrar e girar</summary>
            <div className="field-pair">
              <label className="field"><span>Proporção</span><select value={aspect} onChange={(event) => setAspect(event.target.value)}><option value="original">Original</option>{Object.entries(ASPECTS).filter(([id]) => id !== "3:4").map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}</select></label>
              {framing.aspect && <label className="field"><span>Ajuste</span><select value={framingMode} onChange={(event) => setFramingMode(event.target.value as FramingMode)}><option value="cover">Preencher (corta as sobras)</option><option value="contain">Encaixar (faixas pretas)</option></select></label>}
            </div>
            {framing.aspect && framingMode === "cover" && <label className="field"><span>Parte que aparece</span><input type="range" min="0" max="100" value={focal} onChange={(event) => setFocal(Number(event.target.value))} /></label>}
            <div className="tool-row">
              <button className="button secondary" onClick={() => setRotate(((rotate + (flip ? 270 : 90)) % 360) as Rotation)}>↻ Girar</button>
              <button className="button secondary" aria-pressed={flip} onClick={() => setFlip(!flip)}>⇋ Espelhar</button>
            </div>
          </details>}

          {isVideo && <>
            <label className="field"><span>Tamanho máximo do arquivo</span><select value={target} onChange={(event) => setTarget(event.target.value)}>
              <option value="">Sem limite (escolher a qualidade)</option>
              <option value="half">Metade do original ({formatBytes(file.size / 2)})</option>
              {TARGETS_MB.map((mb) => <option key={mb} value={mb}>Até {mb} MB</option>)}
              <option value="custom">Outro valor…</option>
            </select></label>
            {target === "custom" && <label className="field"><span>Máximo em MB</span><input type="number" inputMode="decimal" min="1" value={customTarget} onChange={(event) => setCustomTarget(event.target.value)} /></label>}
            {limitsSize && targetMb * MB >= file.size && <p className="capability-note">Este vídeo já tem {formatBytes(file.size)}, dentro desse limite. Para diminuir mais, escolha um valor menor.</p>}
            <label className="field"><span>Resolução</span><select value={maxWidth} onChange={(event) => setMaxWidth(Number(event.target.value))}><option value="854">Até 854 px (leve)</option><option value="1280">Até 1280 px (HD)</option><option value="1920">Até 1920 px (Full HD)</option><option value="2560">Até 2560 px</option><option value="3840">Até 3840 px (exigente)</option></select>{plan && <small>{limitsSize ? `No máximo ${plan.width} × ${plan.height}; pode diminuir para caber no tamanho.` : `Saída de ${plan.width} × ${plan.height}. Vídeos menores não são ampliados.`}</small>}</label>
          </>}

          {format === "gif" && <>
            <div className="field-pair">
              <label className="field"><span>Maior lado</span><select value={gifMaxEdge} onChange={(event) => setGifMaxEdge(Number(event.target.value))}><option value="360">360 px</option><option value="480">480 px</option><option value="640">640 px</option><option value="720">720 px</option></select></label>
              <label className="field"><span>Quadros por segundo</span><select value={gifFps} onChange={(event) => setGifFps(Number(event.target.value))}><option value="5">5 · leve</option><option value="8">8 · equilibrado</option><option value="10">10</option><option value="12">12 · fluido</option></select></label>
            </div>
            <label className="field"><span>Cores</span><select value={gifColors} onChange={(event) => setGifColors(Number(event.target.value))}><option value="64">64 · menor</option><option value="128">128 · equilibrado</option><option value="256">256 · melhor gradação</option></select>{plan && <small>Saída de {plan.width} × {plan.height}, até 50 MB.</small>}</label>
          </>}

          {!limitsSize && format !== "gif" && format !== "wav" && <label className="field"><span>Qualidade</span><select value={quality} onChange={(event) => setQuality(event.target.value as "high" | "medium" | "low")}><option value="high">Alta qualidade</option><option value="medium">Equilibrado</option><option value="low">Menor arquivo</option></select></label>}

          {isVideo && info.hasAudio && <label className="check-row"><input type="checkbox" checked={removeAudio} onChange={(event) => setRemoveAudio(event.target.checked)} /><span>Remover áudio</span></label>}
          {keepsAudio && <details className="more" open={config.operation === "volume"}>
            <summary>Volume e transições do som</summary>
            <label className="field range-field"><span><span>Volume</span><output>{volume}%</output></span><input type="range" min="10" max="300" step="10" value={volume} onChange={(event) => setVolume(Number(event.target.value))} /></label>
            {volume > 100 && <p className="capability-note">Se o som original já for alto, aumentar muito pode distorcer.</p>}
            <div className="field-pair">
              <label className="field"><span>Entrada suave</span><select value={fadeIn} onChange={(event) => setFadeIn(Number(event.target.value))}><option value="0">Não</option><option value="1">1 segundo</option><option value="2">2 segundos</option><option value="4">4 segundos</option></select></label>
              <label className="field"><span>Saída suave</span><select value={fadeOut} onChange={(event) => setFadeOut(Number(event.target.value))}><option value="0">Não</option><option value="1">1 segundo</option><option value="2">2 segundos</option><option value="4">4 segundos</option></select></label>
            </div>
          </details>}
        </>}

        {error && <div className="error-box" role="alert"><strong>Este arquivo precisa de atenção</strong><p>{error}</p></div>}
        {progress
          ? <ProgressPanel progress={progress} onCancel={() => controller.current?.abort()} />
          : <button className="button primary wide" disabled={!info} onClick={run}>{format === "gif" ? "Criar GIF" : isVideo ? "Salvar vídeo" : "Salvar áudio"}</button>}
      </div>
    </section>
  );
}

type PreviewProps = {
  file: File;
  video: boolean;
  ratio?: number;
  rotate: Rotation;
  flip: boolean;
  cover: boolean;
  focal: number;
  canCapture: boolean;
  highlightCapture: boolean;
  onStart: (time: number) => void;
  onEnd: (time: number) => void;
  onCapture: (time: number) => void;
};

/** Prévia com o mesmo enquadramento da saída; os botões usam o instante atual. */
function MediaPreview({ file, video, ratio, rotate, flip, cover, focal, canCapture, highlightCapture, onStart, onEnd, onCapture }: PreviewProps) {
  const ref = useObjectUrl<HTMLVideoElement>(file);
  const sideways = rotate === 90 || rotate === 270;
  const now = () => ref.current?.currentTime ?? 0;
  // Deitado, o elemento troca largura por altura; o ponto focal acompanha o giro.
  const position = rotate === 180 || rotate === 270 ? 100 - focal : focal;
  const style: React.CSSProperties = ratio ? {
    width: sideways ? `${100 / ratio}%` : "100%",
    height: sideways ? `${100 * ratio}%` : "100%",
    objectFit: cover ? "cover" : "contain",
    objectPosition: sideways ? `${position}% ${flip ? position : 100 - position}%` : `${flip ? 100 - position : position}% ${position}%`,
    transform: `translate(-50%, -50%) scaleX(${flip ? -1 : 1}) rotate(${rotate}deg)`,
  } : {};
  return (
    <>
      <div className="preview-panel media-preview">
        {video
          ? <div className="video-frame" style={{ aspectRatio: ratio, maxWidth: ratio ? `calc(420px * ${ratio})` : undefined }}><video ref={ref} controls={!rotate && !flip} playsInline preload="metadata" style={style} /></div>
          : <audio ref={ref as unknown as React.RefObject<HTMLAudioElement>} controls preload="metadata" />}
      </div>
      <div className="tool-row" role="group" aria-label="Usar o ponto atual da prévia">
        {(rotate !== 0 || flip) && video && <button className="button secondary" onClick={() => { const element = ref.current; if (element) void (element.paused ? element.play() : element.pause()); }}>▶ / ❚❚</button>}
        <button className="button secondary" onClick={() => onStart(now())}>Início aqui</button>
        <button className="button secondary" onClick={() => onEnd(now())}>Fim aqui</button>
        {canCapture && <button className={`button ${highlightCapture ? "primary" : "secondary"}`} onClick={() => onCapture(now())}>Salvar foto deste ponto</button>}
      </div>
    </>
  );
}
