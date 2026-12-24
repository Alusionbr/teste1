"use client";

import { useEffect, useRef } from "react";

type MediaElement = HTMLImageElement | HTMLVideoElement | HTMLAudioElement;

/**
 * Liga um Blob a um <img>, <video> ou <audio> e revoga a URL quando o arquivo
 * muda ou o elemento sai da tela. A URL nasce no efeito: criá-la na renderização
 * deixava a prévia quebrada ao voltar para os ajustes.
 */
export function useObjectUrl<T extends MediaElement>(blob: Blob) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const url = URL.createObjectURL(blob);
    element.src = url;
    return () => {
      element.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return ref;
}
