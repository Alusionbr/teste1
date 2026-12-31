/*
 * gerar-icones.js — gera icone-192.png e icone-512.png do Fliperama com a zlib do Node.
 * Mesmo desenho do icone.svg (escrito à mão). Uso: node fliperama/gerar-icones.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const FUNDO = [6, 9, 25];
const FORMAS = [
  { tipo: "ret", x: .20, y: .20, w: .20, h: .20, cor: [63, 224, 255] },
  { tipo: "ret", x: .43, y: .20, w: .20, h: .20, cor: [176, 107, 255] },
  { tipo: "ret", x: .20, y: .43, w: .20, h: .20, cor: [255, 138, 61] },
  { tipo: "ret", x: .20, y: .66, w: .20, h: .14, cor: [255, 92, 138] },
  { tipo: "bola", x: .66, y: .64, r: .12, cor: [255, 216, 74] }
];

function desenhar(t) {
  const px = Buffer.alloc(t * t * 4);
  for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) {
    const u = (x + .5) / t, v = (y + .5) / t, i = (y * t + x) * 4;
    let cor = FUNDO;
    for (const f of FORMAS) {
      const dentro = f.tipo === "ret" ? (u >= f.x && u < f.x + f.w && v >= f.y && v < f.y + f.h)
        : ((u - f.x) ** 2 + (v - f.y) ** 2 <= f.r ** 2);
      if (dentro) cor = f.cor;
    }
    px[i] = cor[0]; px[i + 1] = cor[1]; px[i + 2] = cor[2]; px[i + 3] = 255;
  }
  return px;
}
function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = c ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function bloco(tipo, dados) {
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
}
function png(px, t) {
  const cru = Buffer.alloc(t * (t * 4 + 1));
  for (let y = 0; y < t; y++) px.copy(cru, y * (t * 4 + 1) + 1, y * t * 4, (y + 1) * t * 4);
  const cab = Buffer.alloc(13); cab.writeUInt32BE(t, 0); cab.writeUInt32BE(t, 4); cab[8] = 8; cab[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloco("IHDR", cab), bloco("IDAT", zlib.deflateSync(cru, { level: 9 })), bloco("IEND", Buffer.alloc(0))]);
}
for (const t of [192, 512]) {
  const arquivo = path.join(__dirname, "icone-" + t + ".png");
  fs.writeFileSync(arquivo, png(desenhar(t), t));
  console.log("Ícone gerado:", arquivo);
}
