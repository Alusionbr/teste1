"use client";

import { useEffect, useRef, useState } from "react";
import { ProgressPanel } from "@/components/ProgressPanel";
import { ResultPanel } from "@/components/ResultPanel";
import type { ToolActionConfig } from "@/src/config/tool-actions";
import { createGzip, createZip, extractGzip, extractZip, listZip, type ZipItem } from "@/src/engines/archive";
import { friendlyError, isAbort } from "@/src/lib/errors";
import { formatBytes, isArchiveFile } from "@/src/lib/files";
import { formatLimit, getLimits } from "@/src/lib/limits";
import type { Artifact, ProgressUpdate } from "@/src/types";

type Mode = "zip" | "gzip" | "extract";

export function ArchiveStudio({ files, config, onReset }: { files: File[]; config: ToolActionConfig; onReset: () => void }) {
  const extractable = files.length === 1 && isArchiveFile(files[0]);
  const isZip = extractable && !/\.g(z|zip)$/i.test(files[0].name) && files[0].type !== "application/gzip";
  const [mode, setMode] = useState<Mode>(extractable && config.operation !== "zip" && config.operation !== "password" ? "extract" : "zip");
  const [name, setName] = useState("");
  const [usePassword, setUsePassword] = useState(config.operation === "password");
  const [password, setPassword] = useState("");
  const [items, setItems] = useState<ZipItem[] | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [progress, setProgress] = useState<ProgressUpdate | null>(null);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!isZip) return;
    let current = true;
    listZip(files[0])
      .then((list) => {
        if (!current) return;
        setItems(list);
        setChosen(new Set(list.filter((item) => !item.blocked).map((item) => item.index)));
      })
      .catch((reason) => { if (current) setError(friendlyError(reason, "Não foi possível abrir este ZIP.")); });
    return () => { current = false; };
  }, [files, isZip]);

  const run = async () => {
    const abort = new AbortController();
    controller.current = abort;
    setError("");
    setProgress({ value: mode === "zip" || isZip ? 0 : null, label: "Preparando arquivos" });
    try {
      if (mode === "zip") setArtifacts([await createZip(files, setProgress, abort.signal, { name, password: usePassword ? password : undefined })]);
      else if (mode === "gzip") setArtifacts([await createGzip(files[0], abort.signal)]);
      else if (isZip) setArtifacts(await extractZip(files[0], setProgress, abort.signal, { only: chosen, password: password || undefined }));
      else setArtifacts([await extractGzip(files[0], abort.signal)]);
    } catch (reason) {
      if (!isAbort(reason)) setError(friendlyError(reason, "Não foi possível processar o arquivo."));
    } finally {
      setProgress(null);
      controller.current = null;
    }
  };

  if (artifacts.length) return <ResultPanel artifacts={artifacts} onAdjust={() => setArtifacts([])} onReset={onReset} />;

  const available = items?.filter((item) => !item.blocked) ?? [];
  const chosenItems = available.filter((item) => chosen.has(item.index));
  const needsPassword = mode === "extract" && chosenItems.some((item) => item.encrypted);
  const toggle = (index: number) => {
    const next = new Set(chosen);
    if (!next.delete(index)) next.add(index);
    setChosen(next);
  };
  const blocked = mode === "extract" ? isZip && (!chosenItems.length || (needsPassword && !password)) : mode === "zip" && usePassword && password.length < 4;

  return (
    <section className="controls-panel single-panel">
      <div className="control-heading"><div><p className="section-kicker">Arquivos compactados</p><h3>{mode === "extract" ? (items ? `${items.length} arquivo${items.length === 1 ? "" : "s"} no pacote` : "Abrir pacote") : `Compactar ${files.length} arquivo${files.length > 1 ? "s" : ""}`}</h3></div><span>Sem upload</span></div>
      <div className="mode-grid" role="group" aria-label="O que fazer">
        {extractable && <button className={mode === "extract" ? "is-active" : ""} aria-pressed={mode === "extract"} onClick={() => setMode("extract")}><strong>Extrair</strong><span>Escolher o que tirar</span></button>}
        <button className={mode === "zip" ? "is-active" : ""} aria-pressed={mode === "zip"} onClick={() => setMode("zip")}><strong>Criar ZIP</strong><span>Com ou sem senha</span></button>
        {files.length === 1 && !extractable && <button className={mode === "gzip" ? "is-active" : ""} aria-pressed={mode === "gzip"} onClick={() => setMode("gzip")}><strong>Criar GZIP</strong><span>Um único arquivo</span></button>}
      </div>

      {mode === "zip" && <>
        <label className="field"><span>Nome do pacote</span><input value={name} placeholder="file360-arquivos" onChange={(event) => setName(event.target.value)} /></label>
        <label className="check-row"><input type="checkbox" checked={usePassword} onChange={(event) => setUsePassword(event.target.checked)} /><span>Proteger com senha</span></label>
        {usePassword && <label className="field"><span>Senha</span><input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={password} onChange={(event) => setPassword(event.target.value)} /><small>Use pelo menos 4 caracteres e guarde: não há como recuperar. A proteção é AES-256; para abrir pode ser preciso 7-Zip, WinRAR ou Keka, porque o Windows pode não abrir sozinho. Os nomes dos arquivos continuam visíveis.</small></label>}
      </>}

      {mode === "extract" && items && <>
        <div className="list-tools"><span>{chosenItems.length} de {available.length} · {formatBytes(chosenItems.reduce((sum, item) => sum + item.size, 0))}</span><button className="button quiet" onClick={() => setChosen(chosenItems.length === available.length ? new Set() : new Set(available.map((item) => item.index)))}>{chosenItems.length === available.length ? "Desmarcar todos" : "Marcar todos"}</button></div>
        <div className="zip-items">
          {items.map((item) => <label className="check-row" key={item.index}><input type="checkbox" disabled={Boolean(item.blocked)} checked={!item.blocked && chosen.has(item.index)} onChange={() => toggle(item.index)} /><span>{item.path}</span><small>{item.blocked ?? `${item.encrypted ? "🔒 " : ""}${formatBytes(item.size)}`}</small></label>)}
        </div>
        {needsPassword && <label className="field"><span>Senha do ZIP</span><input type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
      </>}

      <p className="capability-note">Neste aparelho: até {getLimits().archiveEntries} itens, {formatLimit(getLimits().archiveBytes)} no pacote e {formatLimit(getLimits().extractedBytes)} extraídos. Caminhos inseguros são bloqueados.</p>
      {error && <div className="error-box" role="alert"><strong>Não foi possível concluir</strong><p>{error}</p></div>}
      {progress
        ? <ProgressPanel progress={progress} onCancel={() => controller.current?.abort()} />
        : <button className="button primary wide" disabled={blocked || (mode === "extract" && isZip && !items)} onClick={run}>{mode === "extract" ? (isZip ? `Extrair ${chosenItems.length} arquivo${chosenItems.length === 1 ? "" : "s"}` : "Extrair conteúdo") : usePassword && mode === "zip" ? "Criar ZIP com senha" : "Compactar"}</button>}
    </section>
  );
}
