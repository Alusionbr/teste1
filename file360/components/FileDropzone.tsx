"use client";

import { useRef } from "react";
import { formatBytes, totalBytes } from "@/src/lib/files";

type Props = {
  files: File[];
  onFiles: (files: File[], append: boolean) => void;
  accept?: string;
  multiple?: boolean;
  dragging: boolean;
  prompt?: string;
};

export function FileDropzone({ files, onFiles, accept, multiple = true, dragging, prompt = "Arraste, cole ou escolha seus arquivos" }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const append = useRef(false);

  const open = (add: boolean) => {
    append.current = add;
    inputRef.current?.click();
  };

  const count = files.length;
  return (
    <section className={`dropzone ${dragging ? "is-dragging" : ""} ${count ? "has-files" : ""}`} aria-label="Área para selecionar arquivos">
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        tabIndex={-1}
        aria-label="Selecionar arquivos"
        accept={accept || undefined}
        multiple={multiple}
        onChange={(event) => {
          const list = event.target.files;
          if (list?.length) onFiles([...list], append.current);
          // Permite escolher o mesmo arquivo de novo depois de removê-lo.
          event.currentTarget.value = "";
          append.current = false;
        }}
      />
      <div className="dropzone-mark" aria-hidden="true">＋</div>
      <div>
        <strong>{dragging ? "Solte para usar" : count ? `${count} arquivo${count > 1 ? "s" : ""} selecionado${count > 1 ? "s" : ""}` : prompt}</strong>
        <p>{count ? `${formatBytes(totalBytes(files))} no total` : "Eles permanecem neste dispositivo."}</p>
      </div>
      <div className="dropzone-actions">
        {count > 0 && multiple && <button className="button secondary" type="button" onClick={() => open(true)}>Adicionar mais</button>}
        <button className={`button ${count ? "quiet" : "primary"}`} type="button" onClick={() => open(false)}>{count ? "Trocar" : "Selecionar arquivos"}</button>
      </div>
    </section>
  );
}
