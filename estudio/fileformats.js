"use strict";
/*
 * fileformats.js — formatos de arquivo em JS puro, sem biblioteca:
 *   WAV  (gravar 16/24 bits; ler PCM 8/16/24/32 e float 32)
 *   MIDI (Standard MIDI File tipo 1: gravar e ler notas)
 *   ZIP  ("stored", sem compressão: gravar e ler o que este app gravou)
 * Tudo trabalha com Uint8Array; roda igual no navegador e no Node (testes).
 */
(function (root) {
  // ---------------- WAV ----------------
  function wavEncode(canais, taxa, bits = 16) {
    const n = canais[0].length, nc = canais.length, bps = bits / 8;
    const dados = n * nc * bps, out = new Uint8Array(44 + dados), v = new DataView(out.buffer);
    const txt = (o, s) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
    txt(0, "RIFF"); v.setUint32(4, 36 + dados, true); txt(8, "WAVE"); txt(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true); v.setUint32(24, taxa, true);
    v.setUint32(28, taxa * nc * bps, true); v.setUint16(32, nc * bps, true); v.setUint16(34, bits, true);
    txt(36, "data"); v.setUint32(40, dados, true);
    let o = 44;
    // Pontilhamento triangular leve ao reduzir para 16 bits (evita chiado granulado em finais suaves).
    const dither = bits === 16 ? () => (Math.random() - Math.random()) / 32768 : () => 0;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
      const s = Math.max(-1, Math.min(1, canais[c][i] + dither()));
      if (bits === 16) { v.setInt16(o, Math.round(s * 32767), true); o += 2; }
      else { const x = Math.round(s * 8388607); out[o] = x & 255; out[o + 1] = (x >> 8) & 255; out[o + 2] = (x >> 16) & 255; o += 3; }
    }
    return out;
  }
  function wavDecode(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tag = o => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Não é um arquivo WAV.");
    let o = 12, fmt = null, dados = null;
    while (o + 8 <= bytes.length) {
      const id = tag(o), tam = v.getUint32(o + 4, true);
      if (id === "fmt ") fmt = { formato: v.getUint16(o + 8, true), canais: v.getUint16(o + 10, true), taxa: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
      if (id === "data") dados = { ini: o + 8, tam: Math.min(tam, bytes.length - o - 8) };
      o += 8 + tam + (tam & 1);
    }
    if (!fmt || !dados) throw new Error("WAV incompleto.");
    const bps = fmt.bits / 8, n = Math.floor(dados.tam / (bps * fmt.canais));
    const canais = Array.from({ length: fmt.canais }, () => new Float32Array(n));
    let p = dados.ini;
    for (let i = 0; i < n; i++) for (let c = 0; c < fmt.canais; c++) {
      let s;
      if (fmt.formato === 3 && fmt.bits === 32) s = v.getFloat32(p, true);
      else if (fmt.bits === 8) s = (bytes[p] - 128) / 128;
      else if (fmt.bits === 16) s = v.getInt16(p, true) / 32768;
      else if (fmt.bits === 24) { let x = bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16); if (x & 0x800000) x |= ~0xffffff; s = x / 8388608; }
      else if (fmt.bits === 32) s = v.getInt32(p, true) / 2147483648;
      else throw new Error("Formato de WAV não suportado.");
      canais[c][i] = s; p += bps;
    }
    return { taxa: fmt.taxa, canais };
  }

  // ---------------- MIDI ----------------
  const PPQ = 96; // pulsos por semínima → 24 por passo (semicolcheia)
  function varLen(n) {
    const b = [n & 0x7f]; n >>= 7;
    while (n > 0) { b.unshift((n & 0x7f) | 0x80); n >>= 7; }
    return b;
  }
  /*
   * pistas: [{nome, canal, notas:[{passo, dur, nota, vel}]}] — tempo em passos.
   * Bateria vai no canal 10 (índice 9), padrão General MIDI.
   */
  function midiEncode({ bpm, pistas, nome = "Pulso Estúdio" }) {
    const pulsosPorPasso = PPQ / 4;
    const chunk = (id, dados) => [...id].map(c => c.charCodeAt(0)).concat([(dados.length >>> 24) & 255, (dados.length >>> 16) & 255, (dados.length >>> 8) & 255, dados.length & 255], dados);
    const textoMeta = (tipo, s) => { const b = [...unescape(encodeURIComponent(s))].map(c => c.charCodeAt(0)); return [0, 0xff, tipo, ...varLen(b.length), ...b]; };
    const us = Math.round(60000000 / bpm);
    const conductor = [...textoMeta(3, nome), 0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, 4, 2, 24, 8, 0, 0xff, 0x2f, 0];
    const chunks = [chunk("MThd", [0, 1, 0, pistas.length + 1, 0, PPQ]), chunk("MTrk", conductor)];
    for (const p of pistas) {
      const ev = [];
      for (const n of p.notas) {
        const t0 = Math.round(n.passo * pulsosPorPasso), t1 = Math.max(t0 + 1, Math.round((n.passo + n.dur) * pulsosPorPasso));
        const vel = Math.max(1, Math.min(127, Math.round(n.vel * 127)));
        ev.push({ t: t0, o: 1, b: [0x90 | p.canal, n.nota & 127, vel] }, { t: t1, o: 0, b: [0x80 | p.canal, n.nota & 127, 0] });
      }
      ev.sort((a, b) => a.t - b.t || a.o - b.o); // note-off antes de note-on no mesmo tique
      const dados = textoMeta(3, p.nome || "Faixa");
      let ant = 0;
      for (const e of ev) { dados.push(...varLen(e.t - ant), ...e.b); ant = e.t; }
      dados.push(0, 0xff, 0x2f, 0);
      chunks.push(chunk("MTrk", dados));
    }
    return new Uint8Array(chunks.flat());
  }
  function midiDecode(bytes) {
    let o = 0;
    const u32 = () => (bytes[o++] << 24 | bytes[o++] << 16 | bytes[o++] << 8 | bytes[o++]) >>> 0;
    const u16 = () => (bytes[o++] << 8) | bytes[o++];
    const id = () => String.fromCharCode(bytes[o++], bytes[o++], bytes[o++], bytes[o++]);
    const vl = () => { let n = 0, b; do { b = bytes[o++]; n = (n << 7) | (b & 0x7f); } while (b & 0x80 && o < bytes.length); return n; };
    if (id() !== "MThd") throw new Error("Não é um arquivo MIDI.");
    const tamH = u32(); const fim0 = o + tamH;
    u16(); const nPistas = u16(); const div = u16(); o = fim0;
    if (div & 0x8000) throw new Error("MIDI com tempo SMPTE não é suportado.");
    const pulsosPorPasso = div / 4;
    let bpm = 120;
    const pistas = [];
    for (let k = 0; k < nPistas && o < bytes.length; k++) {
      if (id() !== "MTrk") break;
      const tam = u32(), fim = o + tam;
      let t = 0, status = 0, nome = "";
      const abertas = new Map(), notas = [], canais = new Set();
      while (o < fim) {
        t += vl();
        let b = bytes[o];
        if (b & 0x80) { status = b; o++; } else b = status;
        const tipo = status & 0xf0, canal = status & 0x0f;
        if (status === 0xff) {
          const meta = bytes[o++], len = vl();
          if (meta === 0x51 && len === 3) bpm = Math.round(60000000 / ((bytes[o] << 16) | (bytes[o + 1] << 8) | bytes[o + 2]));
          if (meta === 0x03) nome = decodeURIComponent(escape(String.fromCharCode(...bytes.subarray(o, o + len))));
          o += len;
        } else if (status === 0xf0 || status === 0xf7) { o += vl(); }
        else if (tipo === 0x90 || tipo === 0x80) {
          const nota = bytes[o++], vel = bytes[o++], chave = canal * 128 + nota;
          if (tipo === 0x90 && vel > 0) { abertas.set(chave, { t, vel }); canais.add(canal); }
          else if (abertas.has(chave)) {
            const a = abertas.get(chave); abertas.delete(chave);
            notas.push({ passo: a.t / pulsosPorPasso, dur: Math.max(0.25, (t - a.t) / pulsosPorPasso), nota, vel: a.vel / 127, canal });
          }
        } else if (tipo === 0xc0 || tipo === 0xd0) o += 1;
        else o += 2;
      }
      o = fim;
      if (notas.length) pistas.push({ nome: nome || `Pista ${pistas.length + 1}`, bateria: canais.has(9), notas: notas.sort((a, b) => a.passo - b.passo) });
    }
    return { bpm, pistas };
  }

  // ---------------- ZIP (stored) ----------------
  const TABELA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABELA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  const utf8 = s => (typeof TextEncoder !== "undefined" ? new TextEncoder().encode(s) : Buffer.from(s, "utf8"));
  const deUtf8 = b => (typeof TextDecoder !== "undefined" ? new TextDecoder().decode(b) : Buffer.from(b).toString("utf8"));
  // arquivos: [{nome, dados: Uint8Array}]
  function zipEncode(arquivos) {
    const partes = [], central = [];
    let off = 0;
    for (const a of arquivos) {
      const nome = utf8(a.nome), crc = crc32(a.dados), n = a.dados.length;
      const loc = new Uint8Array(30 + nome.length), lv = new DataView(loc.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, n, true); lv.setUint32(22, n, true); lv.setUint16(26, nome.length, true);
      loc.set(nome, 30);
      const cen = new Uint8Array(46 + nome.length), cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, n, true); cv.setUint32(24, n, true); cv.setUint16(28, nome.length, true); cv.setUint32(42, off, true);
      cen.set(nome, 46);
      partes.push(loc, a.dados); central.push(cen);
      off += loc.length + n;
    }
    const tamCentral = central.reduce((s, c) => s + c.length, 0);
    const fim = new Uint8Array(22), fv = new DataView(fim.buffer);
    fv.setUint32(0, 0x06054b50, true); fv.setUint16(8, arquivos.length, true); fv.setUint16(10, arquivos.length, true);
    fv.setUint32(12, tamCentral, true); fv.setUint32(16, off, true);
    const tudo = [...partes, ...central, fim], out = new Uint8Array(tudo.reduce((s, p) => s + p.length, 0));
    let p = 0; for (const x of tudo) { out.set(x, p); p += x.length; }
    return out;
  }
  function zipDecode(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let e = bytes.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("Arquivo ZIP inválido.");
    const total = v.getUint16(e + 10, true);
    let o = v.getUint32(e + 16, true);
    const out = [];
    for (let k = 0; k < total; k++) {
      if (v.getUint32(o, true) !== 0x02014b50) throw new Error("ZIP corrompido.");
      const metodo = v.getUint16(o + 10, true), tam = v.getUint32(o + 20, true);
      const ln = v.getUint16(o + 28, true), le = v.getUint16(o + 30, true), lc = v.getUint16(o + 32, true), local = v.getUint32(o + 42, true);
      const nome = deUtf8(bytes.subarray(o + 46, o + 46 + ln));
      if (metodo !== 0) throw new Error(`"${nome}" está comprimido; este app só lê ZIP gerado por ele.`);
      const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      out.push({ nome, dados: bytes.slice(ini, ini + tam) });
      o += 46 + ln + le + lc;
    }
    return out;
  }

  const FORMATS = { wavEncode, wavDecode, midiEncode, midiDecode, zipEncode, zipDecode, crc32, utf8, deUtf8, PPQ };
  if (typeof module !== "undefined" && module.exports) module.exports = FORMATS; else root.FORMATS = FORMATS;
})(typeof window !== "undefined" ? window : globalThis);
