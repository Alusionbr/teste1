"use strict";
/*
 * sounds.js — biblioteca de sons.
 *
 *   Sons do app:      id "pacote/nome", arquivo em sons/<pacote>/<nome>.wav,
 *                     catálogo em sons/sons.json (gerado por tools/make-estudio-sounds.js).
 *   Sons do usuário:  id "u-…", WAV guardado no IndexedDB (gaveta "sons").
 *                     Vêm de importação, gravação do microfone ou do editor.
 *
 * Os buffers decodificados ficam em memória (cache por id). Quem vai tocar
 * chama prepararProjeto() antes, para nenhum som chegar atrasado.
 */
const SONS = (() => {
  let catalogo = { pacotes: [] };
  const porId = new Map();     // id → info (do app e do usuário)
  const buffers = new Map();   // id → AudioBuffer
  const carregando = new Map(); // id → Promise<AudioBuffer>
  let usuario = [];

  async function iniciar() {
    try {
      const r = await fetch(`sons/sons.json?v=${APP_VERSION}`);
      catalogo = await r.json();
    } catch (e) {
      toast("Não consegui abrir a biblioteca de sons do app (sem internet na primeira visita?).", "erro");
    }
    for (const p of catalogo.pacotes) for (const s of p.sons) {
      porId.set(s.id, { ...s, pacote: p.id, pacoteNome: p.nome, cor: p.cor, doApp: true });
      for (const a of s.amostras || []) porId.set(a.id, { ...a, doApp: true });
    }
    await recarregarUsuario();
  }
  async function recarregarUsuario() {
    try { usuario = (await DB.all("sons")).map(s => ({ id: s.id, nome: s.nome, tipo: s.tipo || "bateria", raiz: s.raiz ?? 60, duracao: s.duracao || 0, criadoEm: s.criadoEm, doApp: false })); }
    catch (e) { usuario = []; }
    usuario.sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || ""));
    for (const s of usuario) porId.set(s.id, s);
  }
  const info = id => porId.get(id) || null;
  const nome = id => (info(id) ? info(id).nome : id ? "Som ausente" : "Sem som");

  async function decodificar(bytes) {
    const ctx = ENGINE.ctx();
    return await ctx.decodeAudioData(bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  }
  function buffer(id) {
    if (!id) return Promise.resolve(null);
    if (buffers.has(id)) return Promise.resolve(buffers.get(id));
    if (carregando.has(id)) return carregando.get(id);
    const p = (async () => {
      let bytes;
      if (id.startsWith("u-")) {
        const reg = await DB.get("sons", id);
        if (!reg) throw new Error("Som do usuário não encontrado neste aparelho.");
        bytes = await reg.blob.arrayBuffer();
      } else {
        const i = info(id);
        const r = await fetch(`sons/${i ? i.arquivo : id + ".wav"}`);
        if (!r.ok) throw new Error(`Som ${id} indisponível (${r.status}).`);
        bytes = await r.arrayBuffer();
      }
      const b = await decodificar(bytes);
      buffers.set(id, b);
      return b;
    })();
    carregando.set(id, p);
    p.catch(() => {}).finally(() => carregando.delete(id));
    return p;
  }
  const bufferPronto = id => buffers.get(id) || null;
  function amostraPara(f, nota) {
    const s = info(f.som);
    if (f.tipo !== "sampler" || !s || !s.amostras || !s.amostras.length) return { id: f.som, raiz: f.raiz };
    const alvo = nota - f.raiz + s.raiz;
    const a = s.amostras.reduce((melhor, atual) => Math.abs(atual.raiz - alvo) < Math.abs(melhor.raiz - alvo) ? atual : melhor);
    return { id: a.id, raiz: a.raiz + f.raiz - s.raiz };
  }
  async function prepararSom(id) {
    const s = info(id);
    await Promise.all([id, ...((s && s.amostras) || []).map(a => a.id)].map(buffer));
  }

  function idsDoProjeto(proj) {
    const ids = new Set();
    for (const f of proj.faixas) if (f.som) ids.add(f.som);
    for (const c of proj.clipes) ids.add(c.som);
    return [...ids];
  }
  async function prepararProjeto(proj) {
    const faltando = [];
    await Promise.all(idsDoProjeto(proj).map(id => prepararSom(id).catch(() => faltando.push(id))));
    if (faltando.length) toast(`${faltando.length} som(ns) do projeto não estão neste aparelho. Importe o projeto completo (.zip) para trazê-los.`, "erro");
    return faltando;
  }

  // Grava um som do usuário a partir de um AudioBuffer. Retorna o id.
  async function salvarBuffer(audioBuffer, dados) {
    const canais = [];
    for (let c = 0; c < Math.min(2, audioBuffer.numberOfChannels); c++) canais.push(audioBuffer.getChannelData(c));
    const wav = FORMATS.wavEncode(canais, audioBuffer.sampleRate, 16);
    const id = dados.id || MODEL.uid("u-");
    const reg = { id, nome: (dados.nome || "Som").slice(0, 60), tipo: dados.tipo || "bateria", raiz: dados.raiz ?? 60, duracao: audioBuffer.duration, criadoEm: new Date().toISOString(), blob: new Blob([wav], { type: "audio/wav" }) };
    await DB.put("sons", reg);
    buffers.set(id, audioBuffer);
    await recarregarUsuario();
    return id;
  }
  async function importarArquivo(arquivo) {
    if (arquivo.size > 60 * 1048576) throw new Error(`"${arquivo.name}" passa de 60 MB.`);
    const b = await decodificar(await arquivo.arrayBuffer());
    const nomeBase = arquivo.name.replace(/\.[^.]+$/, "");
    const tipo = b.duration > 6 ? "audio" : "bateria";
    return salvarBuffer(b, { nome: nomeBase, tipo });
  }
  async function wavDoUsuario(id) { const reg = await DB.get("sons", id); return reg ? new Uint8Array(await reg.blob.arrayBuffer()) : null; }
  async function bytesDoSom(id) {
    if (id.startsWith("u-")) return wavDoUsuario(id);
    const i = info(id); const r = await fetch(`sons/${i.arquivo}`); return new Uint8Array(await r.arrayBuffer());
  }
  async function renomear(id, novo) { const reg = await DB.get("sons", id); if (!reg) return; reg.nome = novo.slice(0, 60); await DB.put("sons", reg); await recarregarUsuario(); }
  async function apagar(id) { await DB.del("sons", id); buffers.delete(id); porId.delete(id); await recarregarUsuario(); }
  // Pede ao service worker para guardar todos os sons do app (uso offline completo).
  async function baixarTodos(progresso) {
    const lista = catalogo.pacotes.flatMap(p => p.sons);
    let ok = 0;
    for (const s of lista) {
      try { await prepararSom(s.id); ok++; } catch (e) { /* segue com os outros */ }
      if (progresso) progresso(ok, lista.length);
    }
    return { ok, total: lista.length };
  }

  return {
    iniciar, recarregarUsuario, info, nome, buffer, bufferPronto, amostraPara, prepararSom, prepararProjeto, salvarBuffer, importarArquivo,
    bytesDoSom, renomear, apagar, baixarTodos, decodificar,
    get catalogo() { return catalogo; }, get usuario() { return usuario; },
  };
})();
