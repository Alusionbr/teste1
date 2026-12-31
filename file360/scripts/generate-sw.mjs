// Roda depois do `next build`: lista o que foi publicado em out/ e grava out/sw.js.
import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Acima disso é motor de uso eventual (HEIC, AAC): guarda só quando for usado.
const CORE_FILE_LIMIT = 1.5 * 1024 * 1024;
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const entries = await readdir(out, { recursive: true, withFileTypes: true });
const files = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
const hash = createHash("sha256");
const core = [];
for (const file of files) {
  const path = relative(out, file).split(sep).join("/");
  if (path === "sw.js") continue;
  hash.update(path).update(await readFile(file));
  const page = path.endsWith("index.html");
  const code = path.startsWith("_next/static/") && (await stat(file)).size <= CORE_FILE_LIMIT;
  const identity = /^(manifest\.webmanifest|icon[^/]*\.(png|svg))$/.test(path);
  if (page || code || identity) core.push(encodeURI(`${base}/${page ? path.slice(0, -"index.html".length) : path}`));
}
const version = hash.digest("hex").slice(0, 12);
const template = await readFile(join(here, "sw-template.js"), "utf8");
await writeFile(join(out, "sw.js"), template
  .replace("__VERSION__", version)
  .replace("__BASE__", base)
  .replace("__CORE__", JSON.stringify(core)));
console.log(`sw.js ${version}: ${core.length} arquivos disponíveis sem internet`);
