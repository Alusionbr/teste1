"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useObjectUrl } from "@/components/useObjectUrl";
import { openPdfReader, renderPdfThumbnail } from "@/src/engines/pdf";
import { isImageFile } from "@/src/lib/files";
import type { OrganizerPage } from "@/src/lib/pdf-pages";
import { movePage } from "@/src/lib/pdf-pages";

/**
 * Abre cada PDF uma vez e desenha uma miniatura por vez: várias páginas ao
 * mesmo tempo travavam celulares com pouca memória.
 */
class ThumbnailSource {
  private readers = new Map<File, ReturnType<typeof openPdfReader>>();
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;

  draw(file: File, page: number, canvas: HTMLCanvasElement, stillNeeded: () => boolean): Promise<void> {
    const job = this.queue.then(async () => {
      if (this.closed || !stillNeeded()) return;
      let reader = this.readers.get(file);
      if (!reader) {
        reader = openPdfReader(file);
        this.readers.set(file, reader);
      }
      const document: PDFDocumentProxy = (await reader).document;
      if (!this.closed && stillNeeded()) await renderPdfThumbnail(document, page, canvas, 260);
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  close() {
    this.closed = true;
    for (const reader of this.readers.values()) void reader.then(({ close }) => close()).catch(() => undefined);
    this.readers.clear();
  }
}

function PdfThumb({ source, file, page }: { source: ThumbnailSource; file: File; page: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let needed = true;
    // Só desenha quando a página chega perto da tela.
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      source.draw(file, page, canvas, () => needed).catch(() => { if (needed) setFailed(true); });
    }, { rootMargin: "200px" });
    observer.observe(canvas);
    return () => { needed = false; observer.disconnect(); };
  }, [source, file, page]);
  return <>{failed && <span className="thumb-fallback">Sem prévia</span>}<canvas ref={ref} width={184} height={260} /></>;
}

function ImageThumb({ file }: { file: File }) {
  const ref = useObjectUrl<HTMLImageElement>(file);
  // eslint-disable-next-line @next/next/no-img-element -- Blob local, sem otimização de servidor.
  return <img ref={ref} alt="" decoding="async" />;
}

export function PdfOrganizer({ files, pages, onChange }: { files: File[]; pages: OrganizerPage[]; onChange: (pages: OrganizerPage[]) => void }) {
  const [source, setSource] = useState<ThumbnailSource | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const next = new ThumbnailSource();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- O leitor abre um worker; precisa nascer e fechar com o componente.
    setSource(next);
    return () => next.close();
  }, []);

  const update = (id: string, change: Partial<OrganizerPage>) => onChange(pages.map((page) => (page.id === id ? { ...page, ...change } : page)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= pages.length) return;
    onChange(movePage(pages, from, to));
    setAnnouncement(`Página movida para a posição ${to + 1}.`);
  };

  return (
    <>
      <ol className="page-grid" aria-label="Páginas do novo PDF">
        {pages.map((page, index) => {
          const file = files[page.file];
          const name = files.length > 1 ? `página ${page.page + 1} de ${file.name}` : `página ${page.page + 1}`;
          const position = page.excluded ? null : pages.slice(0, index + 1).filter((item) => !item.excluded).length;
          return (
            <li
              key={page.id}
              className={`page-card ${page.excluded ? "is-excluded" : ""} ${dragged === page.id ? "is-dragged" : ""}`}
              draggable
              onDragStart={(event) => { setDragged(page.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", page.id); }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => { if (dragged) event.preventDefault(); }}
              onDrop={(event) => {
                if (!dragged) return;
                event.preventDefault();
                move(pages.findIndex((item) => item.id === dragged), index);
                setDragged(null);
              }}
            >
              <div className="page-thumb" style={{ transform: `rotate(${page.rotate}deg)` }}>
                {isImageFile(file) ? <ImageThumb file={file} /> : source && <PdfThumb source={source} file={file} page={page.page} />}
              </div>
              <div className="page-label"><strong>{position ?? "fora"}</strong><span title={file.name}>{files.length > 1 ? `${file.name} · ${page.page + 1}` : `Pág. ${page.page + 1}`}</span></div>
              <div className="page-actions">
                <button aria-label={`Mover ${name} para antes`} disabled={index === 0} onClick={() => move(index, index - 1)}>←</button>
                <button aria-label={`Girar ${name}`} onClick={() => update(page.id, { rotate: (page.rotate + 90) % 360 })}>↻</button>
                <button aria-label={page.excluded ? `Incluir ${name}` : `Excluir ${name}`} aria-pressed={page.excluded} onClick={() => update(page.id, { excluded: !page.excluded })}>{page.excluded ? "＋" : "×"}</button>
                <button aria-label={`Mover ${name} para depois`} disabled={index === pages.length - 1} onClick={() => move(index, index + 1)}>→</button>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </>
  );
}
