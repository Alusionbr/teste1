"use client";

import { useEffect, useRef, useState } from "react";
import { PdfOrganizer } from "@/components/PdfOrganizer";
import { ProgressPanel } from "@/components/ProgressPanel";
import { ResultPanel } from "@/components/ResultPanel";
import type { ToolActionConfig } from "@/src/config/tool-actions";
import { buildPdf, DEFAULT_PAGE_OPTIONS, inspectPdf, listPages, PdfPasswordError, pdfToImages, splitPdfPages, type ImagePageOptions } from "@/src/engines/pdf";
import { friendlyError, isAbort } from "@/src/lib/errors";
import { baseName, isImageFile, safeFilename } from "@/src/lib/files";
import { getLimits } from "@/src/lib/limits";
import type { PageOrientation, PageSize } from "@/src/lib/pdf-layout";
import { keepRange, toOrganizerPages, type OrganizerPage } from "@/src/lib/pdf-pages";
import { parsePageRanges } from "@/src/lib/ranges";
import type { Artifact, ProgressUpdate } from "@/src/types";

type Mode = "merge" | "organize" | "split" | "images";
type Props = { files: File[]; config: ToolActionConfig; onReset: () => void };
/** Leitura dos arquivos atuais. `password`: aberto com senha; `locked`: só vira imagem. */
type Reading = { files: File[]; pages: number; locked: boolean; password?: string; grid: OrganizerPage[]; error?: string; asksPassword?: "first" | "wrong" };

export function PdfStudio({ files, config, onReset }: Props) {
  const single = files.length === 1;
  const allImages = files.every(isImageFile);
  const hasImages = files.some(isImageFile);
  const canSplit = single && !allImages;
  const wanted = config.operation === "to-pdf" ? "merge" : config.operation;
  const [chosenMode, setMode] = useState<Mode>(wanted === "merge" || wanted === "split" || wanted === "images" || wanted === "organize" ? wanted : single && !allImages ? "organize" : "merge");
  const [reading, setReading] = useState<Reading | null>(null);
  const [password, setPassword] = useState("");
  const [ranges, setRanges] = useState("");
  const [pageOptions, setPageOptions] = useState<ImagePageOptions>(DEFAULT_PAGE_OPTIONS);
  const [format, setFormat] = useState<"jpeg" | "png">(config.format === "png" ? "png" : "jpeg");
  const [dpi, setDpi] = useState(150);
  const [outcome, setOutcome] = useState<{ files: File[]; artifacts: Artifact[] } | null>(null);
  const [progress, setProgress] = useState<ProgressUpdate | null>(null);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const abort = new AbortController();
    const read = async (): Promise<Reading> => {
      if (files.length === 1 && !isImageFile(files[0])) {
        const info = await inspectPdf(files[0], abort.signal);
        const refs = info.locked ? [] : Array.from({ length: info.pages }, (_, page) => ({ file: 0, page, rotate: 0 }));
        return { files, ...info, grid: toOrganizerPages(refs) };
      }
      const refs = await listPages(files, abort.signal);
      return { files, pages: refs.length, locked: false, grid: toOrganizerPages(refs) };
    };
    read()
      .then((next) => { if (!abort.signal.aborted) { setReading(next); setError(""); } })
      .catch((reason) => {
        if (isAbort(reason) || abort.signal.aborted) return;
        const empty = { files, pages: 0, locked: true, grid: [] };
        setReading(reason instanceof PdfPasswordError
          ? { ...empty, asksPassword: "first" }
          : { ...empty, error: friendlyError(reason, "Não foi possível ler estes arquivos.") });
      });
    return () => abort.abort();
  }, [files]);

  const ready = reading?.files === files ? reading : null;
  const locked = ready?.locked ?? false;
  // A lista mudou e o modo não serve mais? Cai no equivalente mais próximo.
  const mode: Mode = locked ? "images" : (chosenMode === "split" || chosenMode === "images") && !canSplit ? "merge" : chosenMode === "merge" && canSplit ? "organize" : chosenMode;
  const kept = ready?.grid.filter((page) => !page.excluded) ?? [];

  const unlock = async () => {
    setError("");
    try {
      const info = await inspectPdf(files[0], undefined, password);
      setReading({ files, ...info, password, grid: [] });
    } catch (reason) {
      if (reason instanceof PdfPasswordError) setReading({ files, pages: 0, locked: true, grid: [], asksPassword: "wrong" });
      else setError(friendlyError(reason, "Não foi possível abrir este PDF."));
    }
  };

  const applyRange = () => {
    if (!ready) return;
    try {
      setReading({ ...ready, grid: keepRange(ready.grid, ranges) });
      setError("");
    } catch (reason) {
      setError(friendlyError(reason, "Intervalo inválido."));
    }
  };

  const run = async () => {
    if (!ready) return;
    const abort = new AbortController();
    controller.current = abort;
    setError("");
    setProgress({ value: 0, label: "Lendo arquivos" });
    try {
      let artifacts: Artifact[];
      if (mode === "merge" || mode === "organize") {
        const pages = mode === "merge" ? ready.grid.map(({ file, page }) => ({ file, page, rotate: 0 })) : kept;
        const name = allImages ? "imagens" : single ? `${safeFilename(baseName(files[0].name))}-organizado` : "arquivos-juntos";
        artifacts = [await buildPdf(files, pages, pageOptions, `${name}.pdf`, setProgress, abort.signal)];
      } else {
        const selected = parsePageRanges(ranges, ready.pages);
        artifacts = mode === "split"
          ? await splitPdfPages(files[0], selected, abort.signal, setProgress)
          : await pdfToImages(files[0], selected, format, dpi, abort.signal, setProgress, ready.password);
      }
      setOutcome({ files, artifacts });
    } catch (reason) {
      if (!isAbort(reason)) setError(friendlyError(reason, "Não foi possível processar o PDF."));
    } finally {
      setProgress(null);
      controller.current = null;
    }
  };

  if (outcome?.files === files) return <ResultPanel artifacts={outcome.artifacts} onAdjust={() => setOutcome(null)} onReset={onReset} />;

  const modes: Array<{ id: Mode; label: string; detail: string }> = canSplit
    ? [
        { id: "organize", label: "Organizar", detail: "Mudar ordem, girar e excluir" },
        { id: "split", label: "Separar", detail: "Um PDF por página" },
        { id: "images", label: "PDF → imagens", detail: "JPG ou PNG" },
      ]
    : [
        { id: "merge", label: allImages ? "Imagens → PDF" : "Juntar tudo", detail: "Na ordem da lista" },
        { id: "organize", label: "Escolher páginas", detail: "Ver, girar e excluir" },
      ];
  const title = ready?.asksPassword ? "PDF protegido" : ready?.error ? "Arquivo com problema" : !ready ? "Lendo páginas…" : `${ready.pages} página${ready.pages > 1 ? "s" : ""}`;
  const setPage = (change: Partial<ImagePageOptions>) => setPageOptions({ ...pageOptions, ...change });

  return (
    <section className={`controls-panel single-panel ${mode === "organize" ? "is-wide" : ""}`}>
      <div className="control-heading"><div><p className="section-kicker">PDF</p><h3>{title}</h3></div><span>100% local</span></div>

      {ready?.asksPassword && (
        <form className="rename-all" onSubmit={(event) => { event.preventDefault(); void unlock(); }}>
          <label className="field"><span>Senha do PDF</span><input type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={ready.asksPassword === "wrong"} /><small role={ready.asksPassword === "wrong" ? "alert" : undefined}>{ready.asksPassword === "wrong" ? "Senha incorreta. Tente de novo." : "A senha é usada só aqui, para abrir o arquivo."}</small></label>
          <button className="button primary" disabled={!password}>Abrir</button>
        </form>
      )}
      {ready?.error && <div className="error-box" role="alert"><strong>Não foi possível ler</strong><p>{ready.error}</p></div>}

      {ready && !ready.asksPassword && !ready.error && <>
        {locked
          ? <div className="note-box"><strong>PDF protegido</strong><p>A proteção impede reorganizar ou separar as páginas. Dá para salvar as páginas como imagens.</p></div>
          : <div className="mode-grid" role="group" aria-label="O que fazer com o PDF">
              {modes.map((item) => <button key={item.id} className={mode === item.id ? "is-active" : ""} aria-pressed={mode === item.id} onClick={() => setMode(item.id)}><strong>{item.label}</strong><span>{item.detail}</span></button>)}
            </div>}

        {mode === "organize" && <>
          <form className="rename-all" onSubmit={(event) => { event.preventDefault(); applyRange(); }}>
            <label className="field"><span>Manter só algumas páginas</span><input value={ranges} onChange={(event) => setRanges(event.target.value)} placeholder="Ex.: 1-3, 7" /><small>O que ficar de fora continua no fim da grade, caso mude de ideia.</small></label>
            <button className="button secondary" disabled={!ranges.trim()}>Aplicar</button>
          </form>
          <PdfOrganizer key={files.map((file) => file.name + file.size).join("|")} files={files} pages={ready.grid} onChange={(grid) => setReading({ ...ready, grid })} />
        </>}
        {(mode === "split" || mode === "images") && <label className="field"><span>Páginas</span><input value={ranges} onChange={(event) => setRanges(event.target.value)} placeholder={`Todas (1-${ready.pages})`} /><small>Use 1-3, 7. Deixe vazio para todas{mode === "images" ? `; até ${getLimits().pdfImagePages} por vez` : ""}.</small></label>}
        {mode === "images" && <div className="field-pair">
          <label className="field"><span>Formato</span><select value={format} onChange={(event) => setFormat(event.target.value as "jpeg" | "png")}><option value="jpeg">JPG — arquivos menores</option><option value="png">PNG — texto mais nítido</option></select></label>
          <label className="field"><span>Definição</span><select value={dpi} onChange={(event) => setDpi(Number(event.target.value))}><option value="100">Leve · 100 DPI</option><option value="150">Boa · 150 DPI</option><option value="250">Impressão · 250 DPI</option></select></label>
        </div>}
        {hasImages && (mode === "merge" || mode === "organize") && <>
          <div className="field-pair">
            <label className="field"><span>Página das fotos</span><select value={pageOptions.size} onChange={(event) => setPage({ size: event.target.value as PageSize })}><option value="a4">Folha A4</option><option value="image">Do tamanho da foto</option></select></label>
            <label className="field"><span>Margem</span><select value={pageOptions.marginMm} onChange={(event) => setPage({ marginMm: Number(event.target.value) })}><option value="0">Sem margem</option><option value="10">1 cm</option><option value="20">2 cm</option></select></label>
          </div>
          {pageOptions.size === "a4" && <label className="field"><span>Posição da folha</span><select value={pageOptions.orientation} onChange={(event) => setPage({ orientation: event.target.value as PageOrientation })}><option value="auto">Acompanhar cada foto</option><option value="portrait">Sempre em pé</option><option value="landscape">Sempre deitada</option></select><small>A foto inteira aparece, sem cortar nem esticar.</small></label>}
          <label className="check-row"><input type="checkbox" checked={pageOptions.compact} onChange={(event) => setPage({ compact: event.target.checked })} /><span>Otimizar fotos grandes (PDF bem mais leve)</span></label>
        </>}
      </>}

      {error && <div className="error-box" role="alert"><strong>Não foi possível concluir</strong><p>{error}</p></div>}
      {progress
        ? <ProgressPanel progress={progress} onCancel={() => controller.current?.abort()} />
        : !ready?.asksPassword && !ready?.error && <button className="button primary wide" disabled={!ready || (mode === "organize" && !kept.length)} onClick={run}>{mode === "split" ? "Separar páginas" : mode === "images" ? "Salvar como imagens" : mode === "organize" ? `Criar PDF com ${kept.length} página${kept.length === 1 ? "" : "s"}` : "Criar PDF"}</button>}
    </section>
  );
}
