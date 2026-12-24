// Regressão no navegador: abre o site exportado (out/), usa o app como uma
// pessoa usaria e confere o CONTEÚDO dos arquivos baixados.
//
//   pnpm build && pnpm test:browser            roda tudo
//   pnpm test:browser -- video                 só os casos com "video" no nome
//
// Precisa do Playwright com Chromium (npm i -g playwright && playwright install
// chromium). Ele não é dependência do projeto para não pesar na publicação.
// Os arquivos de teste são criados na hora: nada de binário no repositório.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { degrees, PDFDocument } from "pdf-lib";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try {
    return require("playwright");
  } catch {
    return require(join(execSync("npm root -g").toString().trim(), "playwright"));
  }
}

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
const home = await readFile(join(OUT, "index.html"), "utf8").catch(() => {
  throw new Error("Pasta out/ não encontrada. Rode antes: pnpm build");
});
const base = home.match(/"([^"]*)\/_next\//)?.[1] ?? "";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };

const server = createServer(async (request, response) => {
  let path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  if (!path.startsWith(`${base}/`)) return response.writeHead(404).end();
  path = normalize(path.slice(base.length));
  if (path.endsWith("/")) path += "index.html";
  try {
    const body = await readFile(join(OUT, path));
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const URL_HOME = `http://127.0.0.1:${server.address().port}${base}/`;

/* ---------- arquivos de teste ---------- */

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes) => (bytes.reduce((c, byte) => crcTable[(c ^ byte) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) raw.set(pixel(x / width, y / height), y * (width * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const size = Buffer.alloc(4);
    const sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const RED = [220, 30, 30, 255];
const BLUE = [30, 60, 220, 255];
const halves = png(800, 600, (x) => (x < 0.5 ? RED : BLUE));
const noise = png(1400, 1000, () => [Math.random() * 255, Math.random() * 255, Math.random() * 255, 255]);
const transparent = png(200, 200, (x) => (x < 0.5 ? [0, 0, 0, 0] : BLUE));

async function pdf(pages) {
  const document = await PDFDocument.create();
  // Largura diferente em cada página: identifica a ordem depois.
  for (let page = 1; page <= pages; page += 1) document.addPage([200 + page, 300]).drawText(`Pagina ${page}`, { x: 20, y: 250 });
  return Buffer.from(await document.save());
}
const pdfWidths = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((page) => Math.round(page.getWidth()));

const file = (name, buffer, mimeType = "") => ({ name, buffer: Buffer.from(buffer), mimeType });
const PNG = "image/png";
const PDF = "application/pdf";

/* ---------- apoio ---------- */

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

const PHONE = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";

async function open({ offline = false, phone = false } = {}) {
  const context = await browser.newContext({ viewport: phone ? { width: 360, height: 740 } : { width: 1200, height: 900 }, userAgent: phone ? PHONE : undefined, acceptDownloads: true, serviceWorkers: offline ? "allow" : "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(URL_HOME);
  await page.waitForLoadState("networkidle");
  return {
    page, context, errors,
    put: (...files) => page.setInputFiles("input[type=file]", files),
    chip: (name) => page.locator(".objective-strip button", { hasText: name }).first().click(),
    choose: (label, value) => page.locator(".field", { hasText: label }).locator("select").first().selectOption(value),
    async run() {
      await page.locator(".controls-panel .button.primary.wide").click();
      await page.waitForSelector(".result-panel, .error-box", { timeout: 60_000 });
      const error = await page.locator(".error-box").allTextContents();
      assert.deepEqual(error, [], "o app mostrou um erro");
    },
    async download() {
      const [download] = await Promise.all([page.waitForEvent("download"), page.locator(".result-row >> text=Baixar").first().click()]);
      return readFile(await download.path());
    },
    /** Decodifica a imagem no navegador: tamanho e cores nos pontos pedidos (0 a 1). */
    inspect: (bytes, points) => page.evaluate(async ([data, spots]) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context2d = canvas.getContext("2d");
      context2d.drawImage(bitmap, 0, 0);
      return { width: bitmap.width, height: bitmap.height, colors: spots.map(([x, y]) => [...context2d.getImageData(Math.floor(x * bitmap.width), Math.floor(y * bitmap.height), 1, 1).data]) };
    }, [bytes.toString("base64"), points]),
  };
}

const looksLike = (actual, expected, label) => assert.ok(expected.slice(0, 3).every((value, i) => Math.abs(value - actual[i]) < 30), `${label}: ${actual} deveria ser perto de ${expected}`);

/** Grava 3 s de vídeo (vermelho | azul) com um tom, usando o próprio navegador. */
async function recordVideo(page) {
  const data = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const context2d = canvas.getContext("2d");
    const paint = () => {
      context2d.fillStyle = "rgb(220,30,30)";
      context2d.fillRect(0, 0, 160, 180);
      context2d.fillStyle = "rgb(30,60,220)";
      context2d.fillRect(160, 0, 160, 180);
    };
    paint();
    const timer = setInterval(paint, 40);
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const destination = audio.createMediaStreamDestination();
    tone.connect(destination);
    tone.start();
    const recorder = new MediaRecorder(new MediaStream([...canvas.captureStream(25).getTracks(), ...destination.stream.getTracks()]), { mimeType: "video/webm;codecs=vp8,opus" });
    const parts = [];
    recorder.ondataavailable = (event) => parts.push(event.data);
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, 3000));
    recorder.stop();
    await stopped;
    clearInterval(timer);
    await audio.close();
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  });
  return file("clip.webm", Buffer.from(data, "base64"), "video/webm");
}

/** Pico de volume; lança se o arquivo não tiver áudio. */
const audioPeak = (page, bytes) => page.evaluate(async (data) => {
  const context = new OfflineAudioContext(1, 1, 48_000);
  const buffer = await context.decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
  return { seconds: buffer.duration, peak: buffer.getChannelData(0).reduce((max, value) => Math.max(max, Math.abs(value)), 0) };
}, bytes.toString("base64"));

/* ---------- casos ---------- */

const cases = {
  async "imagem: converte, ajusta de novo e mantém a prévia"(app) {
    await app.put(file("foto.png", halves, PNG));
    await app.run();
    const result = await app.inspect(await app.download(), [[0.25, 0.5], [0.75, 0.5]]);
    assert.deepEqual([result.width, result.height], [800, 600]);
    looksLike(result.colors[0], RED, "esquerda");
    await app.page.click("text=Ajustar novamente");
    await app.page.waitForFunction(() => document.querySelector(".stage canvas")?.width > 100);
  },
  async "imagem: respeita o tamanho máximo"(app) {
    await app.put(file("grande.png", noise, PNG));
    await app.chip("Foto até 200 KB");
    await app.run();
    assert.ok((await app.download()).length <= 200 * 1024);
  },
  async "imagem: tarja apaga o conteúdo do arquivo"(app) {
    await app.put(file("print.png", halves, PNG));
    await app.chip("Ocultar dados");
    await app.page.waitForSelector(".stage canvas");
    // O painel já abre com a ferramenta ligada; clicar de novo desligaria.
    const draw = app.page.locator("button", { hasText: "Desenhar tarja" });
    if (await draw.count()) await draw.click();
    const box = await app.page.locator(".stage-layer").boundingBox();
    await app.page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.3);
    await app.page.mouse.down();
    await app.page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.6, { steps: 4 });
    await app.page.mouse.up();
    await app.run();
    const { colors } = await app.inspect(await app.download(), [[0.75, 0.45], [0.75, 0.9]]);
    looksLike(colors[0], [0, 0, 0], "tarja");
    looksLike(colors[1], BLUE, "fora da tarja");
  },
  async "imagem: transparência vira branco no JPG"(app) {
    await app.put(file("logo.png", transparent, PNG));
    await app.choose("Formato", "jpeg");
    await app.run();
    looksLike((await app.inspect(await app.download(), [[0.2, 0.5]])).colors[0], [255, 255, 255], "fundo");
  },
  async "pdf: organiza páginas"(app) {
    await app.put(file("conta.pdf", await pdf(4), PDF));
    await app.page.waitForSelector(".page-card");
    await app.page.click('[aria-label="Excluir página 2"]');
    await app.page.click('[aria-label="Girar página 1"]');
    await app.page.click('[aria-label="Mover página 4 para antes"]');
    await app.run();
    const bytes = await app.download();
    assert.deepEqual(await pdfWidths(bytes), [201, 204, 203]);
    assert.equal((await PDFDocument.load(bytes)).getPage(0).getRotation().angle, degrees(90).angle);
  },
  async "pdf: junta PDF com foto"(app) {
    await app.put(file("conta.pdf", await pdf(2), PDF), file("foto.png", halves, PNG));
    await app.page.waitForSelector(".mode-grid");
    await app.run();
    assert.equal((await pdfWidths(await app.download())).length, 3);
  },
  async "zip: senha na ida e na volta"(app) {
    await app.put(file("texto.docx", "segredo do teste"));
    await app.page.waitForSelector(".routing-note");
    await app.chip("ZIP com senha");
    await app.page.locator(".field", { hasText: "Senha" }).locator("input").first().fill("abc123");
    await app.run();
    const zip = await app.download();
    assert.equal(zip.includes("segredo do teste"), false);
    await app.page.click("text=Processar outro");
    await app.put(file("senha.zip", zip, "application/zip"));
    await app.page.click(".mode-grid >> text=Extrair");
    await app.page.waitForSelector(".zip-items");
    await app.page.locator(".field", { hasText: "Senha do ZIP" }).locator("input").fill("abc123");
    await app.run();
    assert.equal((await app.download()).toString(), "segredo do teste");
  },
  async "video: MP4 mantém o áudio"(app) {
    await app.put(await recordVideo(app.page));
    await app.page.waitForSelector(".media-facts");
    await app.choose("Formato de saída", "mp4");
    await app.run();
    const bytes = await app.download();
    assert.equal(bytes.subarray(4, 8).toString(), "ftyp");
    const audio = await audioPeak(app.page, bytes);
    assert.ok(audio.peak > 0.5 && audio.seconds > 2, JSON.stringify(audio));
  },
  async "video: extrai MP3"(app) {
    await app.put(await recordVideo(app.page));
    await app.page.waitForSelector(".media-facts");
    await app.choose("Formato de saída", "mp3");
    await app.run();
    assert.ok((await audioPeak(app.page, await app.download())).peak > 0.5);
  },
  async "video: limpa temporários sem cortar o download"(app) {
    const temporaries = () => app.page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle("file360-tmp", { create: true });
      const names = [];
      for await (const name of folder.keys()) names.push(name);
      return names;
    });
    // Sobra de uma aba que fechou há dez minutos.
    const leftover = `job-${Date.now() - 600_000}-sobra.mp4`;
    await app.page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory();
      await (await root.getDirectoryHandle("file360-tmp", { create: true })).getFileHandle(name, { create: true });
    }, leftover);
    const convert = async () => {
      await app.page.waitForSelector(".media-facts");
      await app.choose("Formato de saída", "mp3");
      await app.run();
    };
    const video = await recordVideo(app.page);
    await app.put(video);
    await convert();
    const [first, ...others] = await temporaries();
    assert.ok(first && first !== leftover && !others.length, "a sobra antiga deveria ter saído");
    await app.download();
    await app.page.click("text=Processar outro");
    assert.deepEqual(await temporaries(), [first], "o arquivo ainda pode estar sendo copiado");
    await app.put(video);
    await convert();
    await app.page.click("text=Processar outro");
    await app.page.waitForTimeout(300);
    assert.deepEqual(await temporaries(), [first], "resultado não baixado sai na hora");
  },
  async "celular: limites moderados e explicados"(app) {
    await app.put(file("longo.pdf", await pdf(301), PDF));
    await app.page.waitForSelector(".error-box");
    assert.match(await app.page.locator(".error-box").textContent(), /até 300 páginas/);
  },
  async "offline: abre e processa sem internet"(app) {
    await app.page.evaluate(() => navigator.serviceWorker.ready);
    await app.context.setOffline(true);
    await app.page.goto(`${URL_HOME}converter/juntar-pdf/`);
    await app.put(file("conta.pdf", await pdf(2), PDF), file("foto.png", halves, PNG));
    await app.page.waitForSelector(".mode-grid");
    await app.run();
    await app.page.goto(URL_HOME);
    await app.put(file("foto.png", halves, PNG));
    await app.run();
  },
  async "celular: nada passa da largura da tela"(app) {
    const overflow = () => app.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(await overflow() <= 0, "tela inicial");
    await app.put(file("foto.png", halves, PNG));
    await app.page.waitForSelector(".stage canvas");
    assert.ok(await overflow() <= 0, "editor de imagem");
    await app.put(file("conta.pdf", await pdf(3), PDF));
    await app.page.waitForSelector(".page-card");
    assert.ok(await overflow() <= 0, "organizador de PDF");
  },
};

const filter = process.argv.slice(2).filter((value) => value !== "--").join(" ");
const queue = Object.entries(cases).filter(([name]) => name.includes(filter));
const total = queue.length;
let failures = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const [name, run] = queue.shift();
    let app;
    try {
      app = await open({ offline: name.startsWith("offline"), phone: name.startsWith("celular") });
      await run(app);
      assert.deepEqual(app.errors, [], "erros de JavaScript na página");
      console.log(`ok     ${name}`);
    } catch (error) {
      failures += 1;
      console.error(`FALHOU ${name}\n       ${String(error.message).split("\n").slice(0, 6).join("\n       ")}`);
    } finally {
      await app?.context.close();
    }
  }
}));
await browser.close();
server.close();
console.log(`${total - failures} de ${total} casos passaram`);
process.exitCode = failures || !total ? 1 : 0;
