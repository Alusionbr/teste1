"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ActionSearch } from "@/components/ActionSearch";
import { FileDropzone } from "@/components/FileDropzone";
import { FileList } from "@/components/FileList";
import { findToolAction, isToolActionAvailable, isToolActionSuggested, TOOL_ACTIONS } from "@/src/config/tool-actions";
import { routeFiles, toolAccepts, type ToolId } from "@/src/config/tool-routing";

const tools: Array<{ id: ToolId; label: string; detail: string; accept?: string }> = [
  { id: "image", label: "Imagem", detail: "Reduzir, recortar, converter e ocultar", accept: "image/*,.heic,.heif" },
  { id: "pdf", label: "PDF", detail: "Juntar, organizar, separar e criar", accept: "application/pdf,image/*,.heic,.heif" },
  { id: "media", label: "Vídeo e áudio", detail: "Reduzir, cortar, enquadrar e extrair", accept: "video/*,audio/*,.mkv,.mov,.m4v,.flac,.ogg,.opus" },
  { id: "archive", label: "Compactar", detail: "Criar ZIP, pôr senha e extrair" },
];

const studioLoading = () => <div className="engine-loading" aria-live="polite">Carregando ferramenta local…</div>;
const ImageStudio = dynamic(() => import("@/components/studios/ImageStudio").then((module) => module.ImageStudio), { ssr: false, loading: studioLoading });
const PdfStudio = dynamic(() => import("@/components/studios/PdfStudio").then((module) => module.PdfStudio), { ssr: false, loading: studioLoading });
const MediaStudio = dynamic(() => import("@/components/studios/MediaStudio").then((module) => module.MediaStudio), { ssr: false, loading: studioLoading });
const ArchiveStudio = dynamic(() => import("@/components/studios/ArchiveStudio").then((module) => module.ArchiveStudio), { ssr: false, loading: studioLoading });

/** Print colado chega sempre como "image.png"; o horário evita nomes iguais. */
function namePasted(files: File[]): File[] {
  const stamp = new Date().toTimeString().slice(0, 8).replaceAll(":", "-");
  return files.map((file, index) => /^image\.\w+$/.test(file.name)
    ? new File([file], `colado-${stamp}${index ? `-${index + 1}` : ""}.${file.name.split(".").pop()}`, { type: file.type, lastModified: file.lastModified })
    : file);
}

export function File360App({
  initialActionId,
  heading = <>Faça o que precisa.<br />Baixe e pronto.</>,
  description = "Converta, corte, comprima e organize arquivos sem criar conta. Seus arquivos não saem do dispositivo.",
}: {
  initialActionId?: string;
  heading?: React.ReactNode;
  description?: string;
}) {
  const [tool, setTool] = useState<ToolId>(findToolAction(initialActionId)?.category ?? "image");
  // Verdadeiro quando a pessoa escolheu a ferramenta; antes disso o arquivo decide.
  const [explicit, setExplicit] = useState(initialActionId !== undefined);
  const [files, setFiles] = useState<File[]>([]);
  const [actionId, setActionId] = useState(initialActionId);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);

  const applyFiles = (next: File[]) => {
    const action = findToolAction(actionId);
    const keepsAction = action !== undefined && isToolActionAvailable(action, next);
    const route = routeFiles(next, tool, explicit);
    setFiles(next);
    setNotice(route.notice ?? "");
    if (!next.length || keepsAction) return;
    setActionId(undefined);
    setTool(route.tool);
    if (route.tool !== tool) setExplicit(false);
  };

  const receive = (incoming: File[], append: boolean) => applyFiles(append ? [...files, ...incoming] : incoming);

  const selectTool = (next: ToolId) => {
    setExplicit(true);
    setTool(next);
    setActionId(undefined);
    setNotice("");
    if (files.length && !toolAccepts(next, files)) setFiles([]);
  };

  const selectAction = (id: string) => {
    const action = findToolAction(id);
    if (!action) return;
    setExplicit(true);
    setActionId(id);
    setTool(action.category);
    setNotice("");
    if (files.length && !isToolActionAvailable(action, files)) setFiles([]);
    workspace.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const onDrop = useEffectEvent((event: DragEvent) => {
    setDragging(false);
    const dropped = [...(event.dataTransfer?.files ?? [])];
    if (!dropped.length) return;
    event.preventDefault();
    receive(dropped, files.length > 0 && tool !== "media");
  });
  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const pasted = [...(event.clipboardData?.files ?? [])];
    if (!pasted.length) return;
    event.preventDefault();
    receive(namePasted(pasted), files.length > 0 && tool !== "media");
  });

  // A página inteira aceita arrastar e colar: errar a caixa por alguns pixels
  // fazia o navegador abrir o arquivo e perder tudo.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const enter = (event: DragEvent) => { if (hasFiles(event)) { depth += 1; setDragging(true); } };
    const over = (event: DragEvent) => { if (hasFiles(event)) event.preventDefault(); };
    const leave = (event: DragEvent) => { if (hasFiles(event)) { depth = Math.max(0, depth - 1); if (!depth) setDragging(false); } };
    const drop = (event: DragEvent) => { depth = 0; onDrop(event); };
    const paste = (event: ClipboardEvent) => onPaste(event);
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, []);

  const selected = tools.find((item) => item.id === tool)!;
  const action = findToolAction(actionId);
  const config = action?.initialConfig ?? {};
  // Sem arquivo: os objetivos principais. Com arquivo: tudo que serve para ele.
  const chips = TOOL_ACTIONS.filter((item) => files.length ? isToolActionSuggested(item, files) && (item.category === tool || item.featured || item.id === actionId) : item.featured);
  const accept = action ? action.inputTypes.join(",") : explicit ? selected.accept : undefined;
  const reset = () => { setFiles([]); setNotice(""); };
  const settingsKey = actionId ?? "categoria";
  const singleFileKey = `${settingsKey}|${files.map((file) => `${file.name}:${file.size}:${file.lastModified}`).join("|")}`;

  return (
    <main className={files.length ? "is-working" : ""}>
      <header className="site-header shell">
        <a className="brand" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`} aria-label="File360 — início">
          <span className="brand-mark">F</span><span>File360</span>
        </a>
        <div className="privacy-chip"><span aria-hidden="true">●</span> Processamento local</div>
      </header>

      <section className="hero shell">
        <p className="eyebrow">SEU ARQUIVO. RESOLVIDO.</p>
        <h1>{heading}</h1>
        <p className="hero-copy">{description}</p>
      </section>

      <section className="workspace shell" aria-label="Ferramentas File360">
        <nav className="tool-switcher" aria-label="Tipo de ferramenta">
          {tools.map((item) => (
            <button
              className={tool === item.id ? "is-active" : ""}
              key={item.id}
              onClick={() => selectTool(item.id)}
              aria-current={tool === item.id ? "page" : undefined}
            >
              <strong>{item.label}</strong><span>{item.detail}</span>
            </button>
          ))}
        </nav>

        <div className="studio-shell" ref={workspace}>
          <ActionSearch files={files} onSelect={selectAction} />
          <div className="objective-strip" role="group" aria-label={files.length ? "O que dá para fazer com estes arquivos" : "Objetivos rápidos"}>
            {chips.map((item) => <button key={item.id} className={actionId === item.id ? "is-active" : ""} aria-pressed={actionId === item.id} onClick={() => selectAction(item.id)}>{item.name}</button>)}
          </div>
          <div className="studio-intro">
            <div><p className="section-kicker">{selected.label}</p><h2>{action?.name ?? selected.detail}</h2></div>
          </div>
          <FileDropzone files={files} onFiles={receive} accept={accept} multiple={action ? action.availability.maxFiles !== 1 : !(explicit && tool === "media") && !(files.length && tool === "media")} dragging={dragging} />
          {notice && <div className="note-box routing-note" role="status"><p>{notice}</p></div>}
          <FileList files={files} onChange={applyFiles} />
          {files.length > 0 && tool === "image" && <ImageStudio key={settingsKey} files={files} config={config} onReset={reset} />}
          {files.length > 0 && tool === "pdf" && <PdfStudio key={settingsKey} files={files} config={config} onReset={reset} />}
          {files.length > 0 && tool === "media" && <MediaStudio key={singleFileKey} file={files[0]} config={config} onReset={reset} />}
          {files.length > 0 && tool === "archive" && <ArchiveStudio key={singleFileKey} files={files} config={config} onReset={reset} />}
        </div>
      </section>

      <section className="trust-strip shell" aria-label="Privacidade e limites">
        <article><span>01</span><div><strong>Privado de verdade</strong><p>Nenhum upload. O arquivo fica no seu aparelho.</p></div></article>
        <article><span>02</span><div><strong>Sem cadastro</strong><p>Abra, processe e baixe. Sem etapas escondidas.</p></div></article>
        <article><span>03</span><div><strong>Limites honestos</strong><p>O File360 avisa antes de exigir memória demais.</p></div></article>
      </section>

      <footer className="site-footer shell"><span>File360</span><p>Ferramentas locais para tarefas reais.</p></footer>
    </main>
  );
}
