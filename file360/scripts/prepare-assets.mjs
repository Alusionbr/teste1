// Copia do pacote pdfjs-dist os arquivos que o leitor de PDF busca em tempo de
// uso: fontes padrão, mapas de caracteres e decoders de digitalização. A pasta
// public/pdfjs é gerada; não editar nem versionar.
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
const target = join(root, "public", "pdfjs");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const folder of ["standard_fonts", "cmaps", "wasm", "iccs"]) {
  await cp(join(source, folder), join(target, folder), { recursive: true, dereference: true });
}
console.log("Recursos do leitor de PDF copiados para public/pdfjs");
