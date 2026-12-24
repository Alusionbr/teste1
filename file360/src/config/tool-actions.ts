import type { FileCategory } from "@/src/types";
import { isArchiveFile, isAudioFile, isImageFile, isPdfFile, isVideoFile } from "../lib/files.ts";

export type ToolActionConfig = {
  format?: string;
  operation?: string;
  removeAudio?: boolean;
  /** Tamanho máximo do resultado já preenchido, em KB. */
  targetKb?: number;
  /** Proporção de recorte ou enquadramento; ver `ASPECTS`. */
  aspect?: string;
  /** Abre o editor de imagem já em um painel. */
  panel?: "crop" | "redact" | "montage";
};

export type ToolActionAvailability = {
  minFiles?: number;
  maxFiles?: number;
  requires?: "image" | "pdf" | "document" | "video" | "audio" | "media" | "archive";
};

export type ToolActionRoute = {
  group: "converter" | "comprimir" | "cortar";
  slug: string;
  title: string;
  heading: string;
  description: string;
};

export type ToolAction = {
  id: string;
  name: string;
  synonyms: string[];
  category: Exclude<FileCategory, "unknown">;
  inputTypes: string[];
  initialConfig: ToolActionConfig;
  availability: ToolActionAvailability;
  route?: ToolActionRoute;
  featured?: boolean;
};

export const TOOL_ACTIONS: readonly ToolAction[] = [
  {
    id: "reduce-image",
    name: "Reduzir tamanho",
    synonyms: ["comprimir foto", "diminuir imagem", "imagem menor"],
    category: "image",
    inputTypes: ["image/*", ".heic", ".heif"],
    initialConfig: { format: "webp", operation: "compress" },
    availability: { minFiles: 1, requires: "image" },
    featured: true,
    route: {
      group: "comprimir",
      slug: "imagem",
      title: "Comprimir imagem online",
      heading: "Imagens menores, visual preservado.",
      description: "Ajuste tamanho e qualidade e processe lotes localmente.",
    },
  },
  {
    id: "image-target-size",
    name: "Foto até 200 KB",
    synonyms: ["foto menor", "imagem até 500 kb", "foto para formulário", "limite de tamanho", "foto para cadastro"],
    category: "image",
    inputTypes: ["image/*", ".heic", ".heif"],
    initialConfig: { format: "jpeg", targetKb: 200 },
    availability: { minFiles: 1, requires: "image" },
    featured: true,
  },
  {
    id: "crop-image",
    name: "Recortar imagem",
    synonyms: ["cortar foto", "foto 3x4", "foto quadrada", "tirar borda"],
    category: "image",
    inputTypes: ["image/*", ".heic", ".heif"],
    initialConfig: { format: "original", panel: "crop", aspect: "free" },
    availability: { minFiles: 1, requires: "image" },
    route: {
      group: "cortar",
      slug: "imagem",
      title: "Recortar imagem online",
      heading: "Recorte a foto do seu jeito.",
      description: "Recorte livre ou em proporções prontas, gire e espelhe. A prévia é exatamente o que será baixado.",
    },
  },
  {
    id: "redact-image",
    name: "Ocultar dados",
    synonyms: ["esconder cpf", "tapar informação", "censurar print", "borrar nome", "tarja preta", "captura de tela"],
    category: "image",
    inputTypes: ["image/*", ".heic", ".heif"],
    initialConfig: { format: "original", panel: "redact" },
    availability: { minFiles: 1, maxFiles: 1, requires: "image" },
    featured: true,
  },
  {
    id: "montage-images",
    name: "Juntar em uma imagem",
    synonyms: ["montagem", "colagem", "juntar prints", "unir fotos lado a lado", "antes e depois"],
    category: "image",
    inputTypes: ["image/*", ".heic", ".heif"],
    initialConfig: { panel: "montage" },
    availability: { minFiles: 2, maxFiles: 10, requires: "image" },
  },
  {
    id: "images-to-pdf",
    name: "Juntar em PDF",
    synonyms: ["fotos em pdf", "criar pdf", "unir imagens"],
    category: "pdf",
    inputTypes: ["image/*", ".heic", ".heif"],
    initialConfig: { operation: "to-pdf" },
    availability: { minFiles: 1, requires: "image" },
    featured: true,
    route: {
      group: "converter",
      slug: "imagem-para-pdf",
      title: "Converter imagem para PDF online",
      heading: "Imagens em um único PDF.",
      description: "Organize JPG, PNG, WebP ou HEIC e crie um PDF na ordem escolhida.",
    },
  },
  {
    id: "merge-pdf",
    name: "Juntar PDFs",
    synonyms: ["juntar pdf", "unir pdf", "juntar comprovantes", "pdf e foto", "vários pdfs em um", "mesclar"],
    category: "pdf",
    inputTypes: ["application/pdf", ".pdf", "image/*", ".heic", ".heif"],
    initialConfig: { operation: "merge" },
    availability: { minFiles: 2, requires: "document" },
    route: {
      group: "converter", slug: "juntar-pdf", title: "Juntar PDF online",
      heading: "Vários arquivos, um PDF.", description: "Una PDFs e fotos na ordem que quiser, veja as páginas e gire ou exclua antes de baixar.",
    },
  },
  {
    id: "organize-pdf",
    name: "Organizar páginas",
    synonyms: ["excluir página pdf", "girar pdf", "mudar ordem", "extrair páginas", "apagar folha"],
    category: "pdf",
    inputTypes: ["application/pdf", ".pdf"],
    initialConfig: { operation: "organize" },
    availability: { minFiles: 1, requires: "pdf" },
    featured: true,
  },
  {
    id: "split-pdf",
    name: "Separar páginas",
    synonyms: ["dividir pdf", "um pdf por página", "desmembrar"],
    category: "pdf",
    inputTypes: ["application/pdf", ".pdf"],
    initialConfig: { operation: "split" },
    availability: { minFiles: 1, maxFiles: 1, requires: "pdf" },
  },
  {
    id: "remove-video-audio",
    name: "Tirar o som",
    synonyms: ["remover áudio", "vídeo sem som", "silenciar vídeo"],
    category: "media",
    inputTypes: ["video/*", ".mkv", ".mov", ".m4v"],
    initialConfig: { format: "mp4", operation: "remove-audio", removeAudio: true },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    featured: true,
  },
  {
    id: "video-target-size",
    name: "Vídeo até 16 MB",
    synonyms: ["vídeo para mensagem", "vídeo menor", "limite de tamanho", "enviar vídeo", "vídeo para e-mail"],
    category: "media",
    inputTypes: ["video/*", ".mkv", ".mov", ".m4v"],
    initialConfig: { format: "mp4", targetKb: 16 * 1024 },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    featured: true,
  },
  {
    id: "video-vertical",
    name: "Vídeo vertical 9:16",
    synonyms: ["vídeo para stories", "reels", "shorts", "enquadrar", "vídeo em pé", "cortar laterais"],
    category: "media",
    inputTypes: ["video/*", ".mkv", ".mov", ".m4v"],
    initialConfig: { format: "mp4", aspect: "9:16" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
  },
  {
    id: "capture-frame",
    name: "Foto do vídeo",
    synonyms: ["tirar print do vídeo", "capturar quadro", "capa de vídeo", "miniatura", "frame"],
    category: "media",
    inputTypes: ["video/*", ".mkv", ".mov", ".m4v"],
    initialConfig: { operation: "frame" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
  },
  {
    id: "video-to-gif",
    name: "Criar GIF",
    synonyms: ["vídeo para gif", "gif animado", "fazer gif"],
    category: "media",
    inputTypes: ["video/*", ".mkv", ".mov", ".m4v"],
    initialConfig: { format: "gif", operation: "gif" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    featured: true,
    route: {
      group: "converter",
      slug: "video-para-gif",
      title: "Converter vídeo para GIF online",
      heading: "Vídeo para GIF, sem upload.",
      description: "Escolha um trecho curto, ajuste tamanho, FPS e cores e crie um GIF animado no navegador.",
    },
  },
  {
    id: "mov-to-mp4",
    name: "Converter para MP4",
    synonyms: ["mov para mp4", "vídeo compatível"],
    category: "media",
    inputTypes: ["video/*", ".mov"],
    initialConfig: { format: "mp4" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    route: {
      group: "converter", slug: "mov-para-mp4", title: "Converter MOV para MP4 online",
      heading: "MOV para MP4, direto no navegador.",
      description: "Converta vídeos MOV para MP4 sem enviar o arquivo para um servidor. Compatibilidade depende dos codecs disponíveis no seu dispositivo.",
    },
  },
  {
    id: "video-to-mp3",
    name: "Extrair áudio",
    synonyms: ["mp4 para mp3", "tirar áudio", "salvar som"],
    category: "media",
    inputTypes: ["video/*"],
    initialConfig: { format: "mp3" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    route: {
      group: "converter", slug: "mp4-para-mp3", title: "Converter MP4 para MP3 online",
      heading: "Extraia o áudio do MP4.", description: "Transforme um vídeo MP4 em MP3 localmente, com corte preciso por tempo e sem cadastro.",
    },
  },
  {
    id: "heic-to-jpg",
    name: "HEIC para JPG",
    synonyms: ["foto de iphone", "converter heic"],
    category: "image",
    inputTypes: [".heic", ".heif"],
    initialConfig: { format: "jpeg" },
    availability: { minFiles: 1, requires: "image" },
    route: {
      group: "converter", slug: "heic-para-jpg", title: "Converter HEIC para JPG online",
      heading: "HEIC para JPG, sem upload.", description: "Abra fotos de iPhone e gere JPG compatível. O decoder HEIC só é carregado quando necessário.",
    },
  },
  {
    id: "jpg-to-webp",
    name: "JPG para WebP",
    synonyms: ["converter jpg", "imagem para webp"],
    category: "image",
    inputTypes: ["image/jpeg", ".jpg", ".jpeg"],
    initialConfig: { format: "webp" },
    availability: { minFiles: 1, requires: "image" },
    route: {
      group: "converter", slug: "jpg-para-webp", title: "Converter JPG para WebP online",
      heading: "JPG para WebP em lote.", description: "Reduza fotos para a web, ajuste o tamanho máximo e processe várias imagens de uma vez no próprio dispositivo.",
    },
  },
  {
    id: "png-to-jpg",
    name: "PNG para JPG",
    synonyms: ["converter png", "imagem para jpg"],
    category: "image",
    inputTypes: ["image/png", ".png"],
    initialConfig: { format: "jpeg" },
    availability: { minFiles: 1, requires: "image" },
    route: {
      group: "converter", slug: "png-para-jpg", title: "Converter PNG para JPG online",
      heading: "PNG para JPG em segundos.", description: "Converta PNG para JPG com fundo branco, tamanho e qualidade ajustáveis, sem enviar imagens.",
    },
  },
  {
    id: "pdf-to-jpg",
    name: "PDF para imagens",
    synonyms: ["pdf para jpg", "extrair páginas"],
    category: "pdf",
    inputTypes: ["application/pdf", ".pdf"],
    initialConfig: { operation: "images", format: "jpeg" },
    availability: { minFiles: 1, maxFiles: 1, requires: "pdf" },
    route: {
      group: "converter", slug: "pdf-para-jpg", title: "Converter PDF para JPG online",
      heading: "PDF para imagens JPG.", description: "Escolha páginas e exporte JPG em alta definição, uma página por vez para controlar a memória.",
    },
  },
  {
    id: "compress-video",
    name: "Reduzir vídeo",
    synonyms: ["comprimir vídeo", "vídeo menor"],
    category: "media",
    inputTypes: ["video/*"],
    initialConfig: { operation: "compress", format: "mp4" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    route: {
      group: "comprimir", slug: "video", title: "Comprimir vídeo online",
      heading: "Comprima vídeo no dispositivo.", description: "Reduza resolução e qualidade com os codecs disponíveis no navegador.",
    },
  },
  {
    id: "trim-video",
    name: "Cortar vídeo",
    synonyms: ["aparar vídeo", "recortar duração"],
    category: "media",
    inputTypes: ["video/*"],
    initialConfig: { operation: "trim", format: "mp4" },
    availability: { minFiles: 1, maxFiles: 1, requires: "video" },
    route: {
      group: "cortar", slug: "video", title: "Cortar vídeo online",
      heading: "Corte vídeo por tempo.", description: "Defina início e fim e gere um novo vídeo localmente.",
    },
  },
  {
    id: "trim-audio",
    name: "Cortar áudio",
    synonyms: ["aparar áudio", "recortar som"],
    category: "media",
    inputTypes: ["audio/*"],
    initialConfig: { operation: "trim", format: "mp3" },
    availability: { minFiles: 1, maxFiles: 1, requires: "audio" },
    route: {
      group: "cortar", slug: "audio", title: "Cortar áudio online",
      heading: "Corte áudio com precisão.", description: "Escolha o trecho, o formato de saída e processe sem upload.",
    },
  },
  {
    id: "audio-volume",
    name: "Aumentar volume",
    synonyms: ["som baixo", "áudio mais alto", "fade", "entrada suave"],
    category: "media",
    inputTypes: ["audio/*", "video/*"],
    initialConfig: { operation: "volume" },
    availability: { minFiles: 1, maxFiles: 1, requires: "media" },
  },
  {
    id: "create-zip",
    name: "Criar ZIP",
    synonyms: ["zipar", "compactar arquivos", "juntar arquivos", "comprimir pasta"],
    category: "archive",
    inputTypes: [],
    initialConfig: { operation: "zip" },
    availability: { minFiles: 1 },
    featured: true,
  },
  {
    id: "password-zip",
    name: "ZIP com senha",
    synonyms: ["proteger arquivo", "criptografar", "arquivo com senha", "enviar documento seguro"],
    category: "archive",
    inputTypes: [],
    initialConfig: { operation: "password" },
    availability: { minFiles: 1 },
  },
  {
    id: "extract-zip",
    name: "Abrir ZIP",
    synonyms: ["extrair", "descompactar", "deszipar", "abrir gzip"],
    category: "archive",
    inputTypes: [".zip", ".gz", ".gzip", "application/zip", "application/gzip"],
    initialConfig: { operation: "extract" },
    availability: { minFiles: 1, maxFiles: 1, requires: "archive" },
  },
] as const;

type FileLike = Pick<File, "name" | "type">;

function matchesRequirement(file: FileLike, requirement: NonNullable<ToolActionAvailability["requires"]>): boolean {
  switch (requirement) {
    case "image": return isImageFile(file);
    case "pdf": return isPdfFile(file);
    case "document": return isPdfFile(file) || isImageFile(file);
    case "video": return isVideoFile(file);
    case "audio": return isAudioFile(file);
    case "media": return isVideoFile(file) || isAudioFile(file);
    case "archive": return isArchiveFile(file);
  }
}

export function isToolActionAvailable(action: ToolAction, files: readonly FileLike[]): boolean {
  const { minFiles = 0, maxFiles, requires } = action.availability;
  if (files.length < minFiles || (maxFiles !== undefined && files.length > maxFiles)) return false;
  return !requires || files.every((file) => matchesRequirement(file, requires));
}

/**
 * Além de funcionar, faz sentido oferecer? "HEIC para JPG" aceita qualquer foto,
 * mas sugerir isso para quem já tem um JPG só atrapalha.
 */
export function isToolActionSuggested(action: ToolAction, files: readonly FileLike[]): boolean {
  if (!isToolActionAvailable(action, files)) return false;
  if (!action.inputTypes.length || action.inputTypes.some((type) => type.endsWith("/*"))) return true;
  return files.every((file) => action.inputTypes.some((type) => (type.startsWith(".") ? file.name.toLowerCase().endsWith(type) : file.type === type)));
}

export function findToolAction(id: string | undefined): ToolAction | undefined {
  return TOOL_ACTIONS.find((action) => action.id === id);
}

