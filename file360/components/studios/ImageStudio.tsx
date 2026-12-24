"use client";

import { useEffect, useRef, useState } from "react";
import { ImageStage, type StageTool } from "@/components/ImageStage";
import { ProgressPanel } from "@/components/ProgressPanel";
import { ResultPanel } from "@/components/ResultPanel";
import { ASPECTS, aspectValue } from "@/src/config/aspects";
import type { ToolActionConfig } from "@/src/config/tool-actions";
import {
  canExportWebp,
  loadPreviewSource,
  montageImages,
  MONTAGE_MAX_FILES,
  outputSize,
  resolveFormat,
  transformImageBatch,
  type ImageFormat,
  type ImageOptions,
  type PreviewSource,
} from "@/src/engines/images";
import { friendlyError, isAbort } from "@/src/lib/errors";
import { centeredCrop, flipRect, orientedSize, rectToPixels, rotateRectClockwise, type MontageLayout, type Rect, type Rotation } from "@/src/lib/image-tools";
import type { Artifact, ProgressUpdate } from "@/src/types";

type Props = { files: File[]; config: ToolActionConfig; onReset: () => void };
type Outcome = { files: File[]; artifacts: Artifact[]; errors: string[] };
type FormatChoice = ImageOptions["format"];
/** Recorte e tarjas pertencem a UMA imagem; trocar o arquivo descarta. */
type Edits = { file: File; crop?: Rect; redactions: Rect[] };

const TARGETS_KB = [100, 200, 500, 1024, 2048];
const MIN_TARGET_KB = 20;
// WebP e o canvas de vários navegadores não passam de 16383 px por lado.
const MAX_FREE_EDGE = 16_000;

function initialFormat(config: ToolActionConfig): FormatChoice {
  const wanted = config.format ?? "webp";
  if (wanted === "jpeg" || wanted === "png" || wanted === "original") return wanted;
  return canExportWebp() ? "webp" : "jpeg";
}

export function ImageStudio({ files, config, onReset }: Props) {
  const single = files.length === 1;
  const first = files[0];
  const [mode, setMode] = useState<"edit" | "montage">(config.panel === "montage" ? "montage" : "edit");
  const [format, setFormat] = useState<FormatChoice>(() => initialFormat(config));
  const [size, setSize] = useState(config.format === "original" ? "full" : "1920");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [allowUpscale, setAllowUpscale] = useState(false);
  const [target, setTarget] = useState(config.targetKb ? String(config.targetKb) : "");
  const [customTarget, setCustomTarget] = useState("300");
  const [quality, setQuality] = useState(config.format === "original" ? 92 : 82);
  const [rotate, setRotate] = useState<Rotation>(0);
  const [flip, setFlip] = useState(false);
  const [aspect, setAspect] = useState(config.aspect ?? "none");
  const [tool, setTool] = useState<StageTool>(config.panel === "redact" ? "redact" : config.panel === "crop" ? "crop" : "view");
  const [edits, setEdits] = useState<Edits>({ file: first, redactions: [] });
  const [layout, setLayout] = useState<MontageLayout>("vertical");
  const [gap, setGap] = useState(0);
  const [background, setBackground] = useState("#ffffff");
  const [preview, setPreview] = useState<{ file: File; source?: PreviewSource; error?: string } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [progress, setProgress] = useState<ProgressUpdate | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const abort = new AbortController();
    loadPreviewSource(first, abort.signal)
      .then((source) => { if (!abort.signal.aborted) setPreview({ file: first, source }); })
      .catch((error) => { if (!isAbort(error)) setPreview({ file: first, error: friendlyError(error, "Não foi possível abrir esta imagem.") }); });
    return () => abort.abort();
  }, [first]);

  const source = preview?.file === first ? preview.source : undefined;
  const previewError = preview?.file === first ? preview.error : undefined;
  const current: Edits = edits.file === first ? edits : { file: first, redactions: [] };
  const oriented = source && orientedSize(source.width, source.height, rotate);
  const ratio = aspectValue(aspect);
  // No lote o recorte é centralizado; numa imagem só, a pessoa posiciona.
  const defaultCrop = (): Rect | undefined => {
    if (aspect === "none" || !oriented) return undefined;
    return ratio ? centeredCrop(oriented, ratio) : single ? { x: 0.08, y: 0.08, width: 0.84, height: 0.84 } : undefined;
  };
  const crop = aspect === "none" ? undefined : (single ? current.crop : undefined) ?? defaultCrop();
  const cropRatio = ratio && oriented ? (ratio * oriented.height) / oriented.width : undefined;
  const montage = mode === "montage" && files.length > 1;

  const chooseAspect = (next: string) => {
    setAspect(next);
    setEdits({ ...current, crop: undefined });
    if (single) setTool(next === "none" ? "view" : "crop");
  };
  const turn = (direction: 1 | -1) => {
    const steps = direction === 1 ? 1 : 3;
    const spin = (rect: Rect) => { let next = rect; for (let step = 0; step < steps; step += 1) next = rotateRectClockwise(next); return next; };
    // Com a imagem espelhada, girar a original para a esquerda é o que aparece como direita.
    const delta = (flip ? -direction : direction) * 90;
    setRotate((((rotate + delta) % 360 + 360) % 360) as Rotation);
    setEdits({ ...current, crop: current.crop && !ratio ? spin(current.crop) : undefined, redactions: current.redactions.map(spin) });
  };
  const mirror = () => {
    setFlip(!flip);
    setEdits({ ...current, crop: current.crop && flipRect(current.crop), redactions: current.redactions.map(flipRect) });
  };

  const targetKb = target === "custom" ? Number(customTarget) : Number(target);
  const singleFormat = resolveFormat(first, format);
  const canTarget = singleFormat !== "png" || !single;
  const usesTarget = target !== "" && canTarget && format !== "png";
  const options: ImageOptions = {
    format,
    ...(size === "custom"
      ? { box: { width: Number(customWidth) || undefined, height: Number(customHeight) || undefined }, allowUpscale }
      : { maxEdge: size === "full" ? MAX_FREE_EDGE : Number(size) }),
    quality,
    targetBytes: usesTarget ? Math.max(MIN_TARGET_KB, targetKb || 0) * 1024 : undefined,
    rotate,
    flipHorizontal: flip,
    crop: single ? crop : undefined,
    cropAspect: single ? undefined : ratio,
    redactions: single ? current.redactions : undefined,
    background,
  };
  const expected = source && !montage ? outputSize(source, { ...options, crop }) : undefined;
  const cropPixels = crop && oriented ? rectToPixels(crop, oriented) : undefined;

  const run = async () => {
    const abort = new AbortController();
    controller.current = abort;
    setErrors([]);
    setProgress({ value: 0, label: "Preparando imagens" });
    try {
      const result = montage
        ? { artifacts: [await montageImages(files, { layout, gap, background, format: format === "original" ? "jpeg" : format, quality }, abort.signal, setProgress)], errors: [] }
        : await transformImageBatch(files, options, abort.signal, setProgress);
      if (result.artifacts.length) setOutcome({ files, ...result });
      else setErrors(result.errors);
    } catch (error) {
      if (!isAbort(error)) setErrors([friendlyError(error, "Não foi possível processar as imagens.")]);
    } finally {
      setProgress(null);
      controller.current = null;
    }
  };

  // Mudou a lista de arquivos? O resultado antigo não vale mais.
  if (outcome?.files === files) return <ResultPanel artifacts={outcome.artifacts} errors={outcome.errors} onAdjust={() => setOutcome(null)} onReset={onReset} />;

  return (
    <section className="editor-grid">
      <div className="preview-column">
        <div className="preview-panel image-preview">
          {source
            ? <ImageStage source={source} rotate={montage ? 0 : rotate} flip={!montage && flip} tool={single ? tool : "view"} crop={montage ? undefined : crop} cropRatio={cropRatio} redactions={single ? current.redactions : []} label={`Prévia de ${first.name}`} onCrop={(next) => setEdits({ ...current, crop: next })} onRedact={(rect) => setEdits({ ...current, redactions: [...current.redactions, rect] })} />
            : <p className="preview-status" role="status">{previewError ?? "Abrindo imagem…"}</p>}
        </div>
        {source && <p className="preview-caption">
          {!single && <>Prévia da primeira de {files.length}. </>}
          Original {source.width} × {source.height}
          {expected && <> → <strong>{expected.width} × {expected.height}</strong></>}
        </p>}
        {!montage && <div className="tool-row" role="group" aria-label="Orientação">
          <button className="button secondary" onClick={() => turn(-1)} aria-label="Girar para a esquerda">↺ Girar</button>
          <button className="button secondary" onClick={() => turn(1)} aria-label="Girar para a direita">↻ Girar</button>
          <button className="button secondary" onClick={mirror} aria-pressed={flip}>⇋ Espelhar</button>
        </div>}
      </div>

      <div className="controls-panel">
        <div className="control-heading"><div><p className="section-kicker">Saída</p><h3>{single ? "Ajuste sua imagem" : montage ? `Juntar ${files.length} imagens` : `${files.length} imagens em lote`}</h3></div><span>Metadados removidos</span></div>
        {!single && <div className="segmented two" role="group" aria-label="O que fazer com as imagens">
          <button className={montage ? "" : "is-active"} aria-pressed={!montage} onClick={() => setMode("edit")}>Uma por uma</button>
          <button className={montage ? "is-active" : ""} aria-pressed={montage} onClick={() => setMode("montage")}>Juntar em uma</button>
        </div>}

        {montage ? <>
          <label className="field"><span>Disposição</span><select value={layout} onChange={(event) => setLayout(event.target.value as MontageLayout)}><option value="vertical">Uma embaixo da outra</option><option value="horizontal">Lado a lado</option><option value="grid">Grade de 2 colunas</option></select></label>
          <div className="field-pair">
            <label className="field"><span>Espaço entre elas</span><select value={gap} onChange={(event) => setGap(Number(event.target.value))}><option value="0">Sem espaço</option><option value="16">Pequeno</option><option value="40">Médio</option><option value="80">Grande</option></select></label>
            <label className="field"><span>Cor de fundo</span><input type="color" value={background} onChange={(event) => setBackground(event.target.value)} /></label>
          </div>
          {files.length > MONTAGE_MAX_FILES && <p className="capability-note">Junte no máximo {MONTAGE_MAX_FILES} imagens por vez; remova algumas da lista.</p>}
        </> : <>
          <label className="field"><span>Recorte</span><select value={!single && aspect === "free" ? "none" : aspect} onChange={(event) => chooseAspect(event.target.value)}>
            <option value="none">Imagem inteira</option>
            {single && <option value="free">Livre</option>}
            {Object.entries(ASPECTS).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
          </select><small>{cropPixels && single ? `Arraste a área ou os cantos. Recorte de ${cropPixels.width} × ${cropPixels.height} px.` : !single && ratio ? "No lote, o recorte fica centralizado em todas." : "A área clara da prévia é o que será salvo."}</small></label>
          {single && <div className="field">
            <span>Ocultar informação</span>
            <div className="tool-row">
              <button className={`button secondary ${tool === "redact" ? "is-active" : ""}`} aria-pressed={tool === "redact"} onClick={() => setTool(tool === "redact" ? (crop ? "crop" : "view") : "redact")}>{tool === "redact" ? "Concluir tarjas" : "Desenhar tarja"}</button>
              {current.redactions.length > 0 && <>
                <button className="button quiet" onClick={() => setEdits({ ...current, redactions: current.redactions.slice(0, -1) })}>Desfazer</button>
                <button className="button quiet" onClick={() => setEdits({ ...current, redactions: [] })}>Limpar</button>
              </>}
            </div>
            <small>{tool === "redact" ? "Arraste sobre a imagem para cobrir CPF, nome ou endereço." : "A tarja preta substitui os pixels: o que ficou embaixo não vai no arquivo baixado."}</small>
          </div>}
        </>}

        <label className="field"><span>Formato</span><select value={format} onChange={(event) => setFormat(event.target.value as ImageFormat)}>
          {!montage && <option value="original">Manter o formato original</option>}
          <option value="jpeg">JPG — aceito em todo lugar</option>
          {canExportWebp() && <option value="webp">WebP — menor, para a web</option>}
          <option value="png">PNG — sem perda, com transparência</option>
        </select></label>

        {!montage && <>
          {format !== "png" && canTarget && <label className="field"><span>Tamanho máximo do arquivo</span><select value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Sem limite (escolher a qualidade)</option>
            {TARGETS_KB.map((kb) => <option key={kb} value={kb}>Até {kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`}</option>)}
            <option value="custom">Outro valor…</option>
          </select></label>}
          {usesTarget && target === "custom" && <label className="field"><span>Máximo em KB</span><input type="number" inputMode="numeric" min={MIN_TARGET_KB} value={customTarget} onChange={(event) => setCustomTarget(event.target.value)} /><small>Mínimo de {MIN_TARGET_KB} KB.</small></label>}
          <label className="field"><span>Dimensões</span><select value={size} onChange={(event) => setSize(event.target.value)}>
            <option value="full">Manter o tamanho original</option>
            <option value="800">Maior lado com 800 px</option>
            <option value="1200">Maior lado com 1200 px</option>
            <option value="1920">Maior lado com 1920 px</option>
            <option value="2560">Maior lado com 2560 px</option>
            <option value="custom">Definir largura e altura…</option>
          </select></label>
          {size === "custom" && <>
            <div className="field-pair">
              <label className="field"><span>Largura (px)</span><input type="number" inputMode="numeric" min="1" placeholder="automática" value={customWidth} onChange={(event) => setCustomWidth(event.target.value)} /></label>
              <label className="field"><span>Altura (px)</span><input type="number" inputMode="numeric" min="1" placeholder="automática" value={customHeight} onChange={(event) => setCustomHeight(event.target.value)} /></label>
            </div>
            <label className="check-row"><input type="checkbox" checked={allowUpscale} onChange={(event) => setAllowUpscale(event.target.checked)} /><span>Permitir ampliar imagem menor</span></label>
            <p className="capability-note">A imagem cabe nessa medida sem esticar. Para preencher exatamente, recorte antes na mesma proporção.</p>
          </>}
        </>}
        {singleFormat !== "png" && !(usesTarget && !montage) && <label className="field range-field"><span><span>Qualidade</span><output>{quality}%</output></span><input type="range" min="35" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label>}
        {errors.length > 0 && <div className="error-box" role="alert"><strong>Não foi possível concluir</strong>{errors.map((error) => <p key={error}>{error}</p>)}</div>}
        {progress
          ? <ProgressPanel progress={progress} onCancel={() => controller.current?.abort()} />
          : <button className="button primary wide" disabled={(single && Boolean(previewError)) || (montage && files.length > MONTAGE_MAX_FILES)} onClick={run}>{montage ? "Juntar imagens" : single ? "Salvar imagem" : `Processar ${files.length} imagens`}</button>}
      </div>
    </section>
  );
}
