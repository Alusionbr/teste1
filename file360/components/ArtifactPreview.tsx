"use client";

import { useObjectUrl } from "@/components/useObjectUrl";
import { extensionOf } from "@/src/lib/files";
import type { Artifact } from "@/src/types";

function ImagePreview({ blob, alt }: { blob: Blob; alt: string }) {
  const ref = useObjectUrl<HTMLImageElement>(blob);
  // eslint-disable-next-line @next/next/no-img-element -- Blob local, sem otimização de servidor.
  return <img ref={ref} alt={alt} loading="lazy" decoding="async" />;
}

function VideoPreview({ blob }: { blob: Blob }) {
  const ref = useObjectUrl<HTMLVideoElement>(blob);
  return <video ref={ref} controls playsInline preload="metadata" />;
}

function AudioPreview({ blob }: { blob: Blob }) {
  const ref = useObjectUrl<HTMLAudioElement>(blob);
  return <audio ref={ref} controls preload="metadata" />;
}

/** Mostra o resultado antes de baixar. `compact` é a miniatura da lista. */
export function ArtifactPreview({ artifact, compact = false }: { artifact: Artifact; compact?: boolean }) {
  const { type } = artifact.blob;
  if (type.startsWith("image/")) return <div className={compact ? "result-thumb" : "result-preview"}><ImagePreview blob={artifact.blob} alt={compact ? "" : `Prévia de ${artifact.name}`} /></div>;
  if (compact) return <div className="result-thumb" aria-hidden="true">{extensionOf(artifact.name).toUpperCase() || "—"}</div>;
  if (type.startsWith("video/")) return <div className="result-preview"><VideoPreview blob={artifact.blob} /></div>;
  if (type.startsWith("audio/")) return <div className="result-preview"><AudioPreview blob={artifact.blob} /></div>;
  if (type === "application/pdf") {
    const open = () => {
      const url = URL.createObjectURL(artifact.blob);
      window.open(url, "_blank", "noopener");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    };
    return <button className="button quiet preview-link" onClick={open}>Conferir o PDF em outra aba ↗</button>;
  }
  return null;
}
