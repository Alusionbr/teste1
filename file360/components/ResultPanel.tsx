"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createZip } from "@/src/engines/archive";
import { downloadBlob } from "@/src/lib/download";
import { ArtifactPreview } from "@/components/ArtifactPreview";
import { friendlyError } from "@/src/lib/errors";
import { baseName, compareSizes, extensionOf, formatBytes, resultFilename, safeFilename, sequenceNames } from "@/src/lib/files";
import { canShareFiles, shareFiles } from "@/src/lib/share";
import type { Artifact } from "@/src/types";

type ResultPanelProps = {
  artifacts: Artifact[];
  errors?: string[];
  onAdjust: () => void;
  onReset: () => void;
};

export function ResultPanel({ artifacts, errors = [], onAdjust, onReset }: ResultPanelProps) {
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState("");
  const [unshareableIds, setUnshareableIds] = useState<Set<string>>(() => new Set());
  const [prefix, setPrefix] = useState("");
  const [sharing, setSharing] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState("");
  const [names, setNames] = useState<Record<string, string>>(() => Object.fromEntries(artifacts.map((artifact) => [artifact.id, baseName(artifact.name)])));
  const cleaned = useRef(new Set<string>());
  const downloads = useRef(new Map<string, number>());
  const pendingCleanup = useRef<number | null>(null);
  const artifactsRef = useRef(artifacts);
  const artifactKey = useMemo(() => artifacts.map((artifact) => artifact.id).join("|"), [artifacts]);

  const filenameFor = (artifact: Artifact) => resultFilename(names[artifact.id] ?? baseName(artifact.name), artifact.name);
  const fileFor = (artifact: Artifact) => new File([artifact.blob], filenameFor(artifact), { type: artifact.blob.type });

  const cleanupArtifacts = async (owned: Artifact[]) => {
    await Promise.all(owned.map(async (artifact) => {
      if (cleaned.current.has(artifact.id)) return;
      cleaned.current.add(artifact.id);
      const started = downloads.current.get(artifact.id);
      if (!started) return artifact.cleanup?.();
      // O navegador ainda pode estar copiando um arquivo grande: espera o tempo
      // de gravar a 20 MB/s, com folga. Se a aba fechar, a próxima visita limpa.
      const wait = started + 60_000 + artifact.blob.size / 20_000 - Date.now();
      window.setTimeout(() => void artifact.cleanup?.(), Math.max(0, wait));
    }));
  };

  useEffect(() => {
    artifactsRef.current = artifacts;
  }, [artifacts]);

  useEffect(() => {
    if (pendingCleanup.current !== null) {
      window.clearTimeout(pendingCleanup.current);
      pendingCleanup.current = null;
    }
    const owned = artifacts;
    return () => {
      pendingCleanup.current = window.setTimeout(() => void cleanupArtifacts(owned), 0);
    };
  // A chave estável evita limpar o resultado em re-renders do próprio painel.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifactKey]);

  useEffect(() => {
    const cleanup = (event: PageTransitionEvent) => {
      if (!event.persisted) void cleanupArtifacts(artifactsRef.current);
    };
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
    };
  // O listener usa artifactsRef para não ser recriado durante a edição do nome.
  }, []);

  if (!artifacts.length) return null;

  const downloadAll = async () => {
    setZipError("");
    setZipping(true);
    try {
      const files = artifacts.map(fileFor);
      const zip = await createZip(files, undefined, undefined, { name: prefix });
      downloadBlob(zip.blob, zip.name);
    } catch (error) {
      setZipError(friendlyError(error, "Não foi possível criar o ZIP. Baixe os arquivos individualmente."));
    } finally {
      setZipping(false);
    }
  };

  const share = async (shared: Artifact[]) => {
    setShareMessage("");
    setSharing(shared.length > 1 ? "all" : shared[0].id);
    try {
      const result = await shareFiles(shared.map(fileFor));
      if (result === "shared") setShareMessage(shared.length > 1 ? "Arquivos compartilhados." : "Arquivo compartilhado.");
      else if (result === "unavailable") {
        setUnshareableIds((current) => new Set([...current, ...shared.map((artifact) => artifact.id)]));
      }
    } catch (error) {
      setShareMessage(friendlyError(error, "Não foi possível compartilhar. O download continua disponível."));
    } finally {
      setSharing(null);
    }
  };

  const renameAll = () => {
    const sequence = sequenceNames(prefix, artifacts.length);
    setNames(Object.fromEntries(artifacts.map((artifact, index) => [artifact.id, sequence[index]])));
  };

  const leaveResult = async (next: () => void) => {
    await cleanupArtifacts(artifacts);
    next();
  };

  const measured = artifacts.filter((artifact) => artifact.inputBytes);
  const saving = measured.length === artifacts.length
    ? compareSizes(measured.reduce((sum, item) => sum + item.inputBytes!, 0), measured.reduce((sum, item) => sum + item.blob.size, 0))
    : null;
  const several = artifacts.length > 1;

  return (
    <section className="result-panel" aria-labelledby="result-title">
      <div className="result-heading">
        <span className="success-mark" aria-hidden="true">✓</span>
        <div>
          <h2 id="result-title">Processamento concluído</h2>
          <p>{errors.length ? `${artifacts.length} concluído(s) · ${errors.length} precisa(m) de atenção.` : artifacts.length === 1 ? "Seu arquivo está pronto." : `${artifacts.length} arquivos estão prontos.`}</p>
        </div>
      </div>
      {saving && <p className={`saving ${saving.trend}`} role="status"><strong>{saving.headline}</strong> <span>{saving.detail}</span></p>}
      {!several && <ArtifactPreview artifact={artifacts[0]} />}
      {errors.length > 0 && <div className="error-box" role="alert"><strong>Alguns arquivos não foram concluídos</strong>{errors.map((error, index) => <p key={`${error}-${index}`}>{error}</p>)}</div>}
      {zipError && <div className="error-box" role="alert"><strong>O ZIP não foi criado</strong><p>{zipError}</p><p>Os downloads individuais continuam disponíveis.</p></div>}
      {shareMessage && <p className="result-message" aria-live="polite">{shareMessage}</p>}
      {several && (
        <form className="rename-all" onSubmit={(event) => { event.preventDefault(); renameAll(); }}>
          <label className="field"><span>Renomear todos em sequência</span><input value={prefix} placeholder="Ex.: comprovante" onChange={(event) => setPrefix(event.target.value)} /></label>
          <button className="button secondary" disabled={!prefix.trim()}>Aplicar</button>
        </form>
      )}
      <div className="result-list">
        {artifacts.map((artifact) => (
          <div className="result-row" key={artifact.id}>
            {several && <ArtifactPreview artifact={artifact} compact />}
            <div className="result-copy">
              <label className="result-name"><span className="sr-only">Nome do resultado</span><input aria-label={`Nome do resultado ${artifact.name}`} value={names[artifact.id] ?? ""} onChange={(event) => setNames((current) => ({ ...current, [artifact.id]: event.target.value }))} onBlur={() => setNames((current) => ({ ...current, [artifact.id]: safeFilename(current[artifact.id] ?? "", "arquivo") }))} /><span>.{extensionOf(artifact.name)}</span></label>
              <span title={artifact.detail}>{formatBytes(artifact.blob.size)}{artifact.detail ? ` · ${artifact.detail}` : ""}</span>
            </div>
            <div className="result-row-actions">
              {!unshareableIds.has(artifact.id) && canShareFiles([fileFor(artifact)]) && <button className="button secondary" disabled={sharing === artifact.id} onClick={() => void share([artifact])}>{sharing === artifact.id ? "Abrindo…" : "Compartilhar"}</button>}
              <button className={`button ${several ? "secondary" : "primary"}`} onClick={() => { downloads.current.set(artifact.id, Date.now()); downloadBlob(artifact.blob, filenameFor(artifact)); }}>Baixar</button>
            </div>
          </div>
        ))}
      </div>
      <div className="result-actions">
        {several && <button className="button primary" disabled={zipping} onClick={downloadAll}>{zipping ? "Criando ZIP…" : "Baixar tudo em ZIP"}</button>}
        {several && artifacts.length <= 10 && !artifacts.some((artifact) => unshareableIds.has(artifact.id)) && canShareFiles(artifacts.map(fileFor)) && <button className="button secondary" disabled={sharing !== null} onClick={() => void share(artifacts)}>{sharing === "all" ? "Abrindo…" : "Compartilhar todos"}</button>}
        <button className="button secondary" disabled={sharing !== null} onClick={() => void leaveResult(onAdjust)}>Ajustar novamente</button>
        <button className="button quiet" disabled={sharing !== null} onClick={() => void leaveResult(onReset)}>Processar outro</button>
      </div>
    </section>
  );
}
