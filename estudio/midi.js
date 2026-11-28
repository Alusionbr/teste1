"use strict";
/*
 * midi.js — teclado/controlador MIDI pela Web MIDI (Chrome, Edge, Opera e
 * Android; o Safari não oferece). Nota toca a faixa de notas aberta no
 * Teclado (ou a faixa selecionada); a roda de modulação (CC 1) mexe no filtro
 * da faixa selecionada; CC 7 no volume. Só pede acesso quando o usuário clica.
 */
const MIDI = (() => {
  let acesso = null, entradas = [];
  const suportado = () => !!navigator.requestMIDIAccess;
  function status() {
    if (!suportado()) return "Este navegador não tem acesso a MIDI (use Chrome ou Edge no computador ou no Android).";
    if (!acesso) return "Conecte o teclado pelo cabo USB (ou Bluetooth) e toque em Conectar.";
    return entradas.length ? `Conectado: ${entradas.map(e => e.name).join(", ")}. As notas tocam a faixa aberta no Teclado.` : "Acesso liberado, mas nenhum aparelho MIDI encontrado.";
  }
  function alvo() {
    const f = faixaSel();
    if (f && f.tipo !== "audio") return f;
    return APP.proj.faixas.find(x => x.tipo === "synth" || x.tipo === "sampler") || null;
  }
  function mensagem(e) {
    const [s, d1, d2] = e.data, tipo = s & 0xf0;
    const f = alvo(); if (!f) return;
    if (tipo === 0x90 && d2 > 0) {
      if (f.tipo === "bateria") ENGINE.previa(f.id, 60, d2 / 127);
      else if (APP.visao === "teclado") UI.telas.teclado.iniciar(d1, d2 / 127); else ENGINE.iniciarNota(f.id, d1, d2 / 127);
    } else if (tipo === 0x80 || (tipo === 0x90 && d2 === 0)) {
      if (f.tipo === "bateria") return;
      if (APP.visao === "teclado") UI.telas.teclado.soltar(d1); else ENGINE.soltarNota(f.id, d1);
    } else if (tipo === 0xb0 && (d1 === 1 || d1 === 7 || d1 === 74)) {
      editar("Controle MIDI", p => {
        const a = MODEL.acharFaixa(p, f.id); if (!a) return;
        if (d1 === 7) a.mix.volume = (d2 / 127) * 1.2;
        else a.mix.filtro.freq = 40 * Math.pow(500, d2 / 127);
      }, { chave: "midi-cc" + d1 + f.id, leve: true });
    }
  }
  function ligar() {
    entradas = [...acesso.inputs.values()];
    for (const i of entradas) i.onmidimessage = mensagem;
  }
  async function conectar() {
    if (!suportado()) return toast(status(), "erro");
    try {
      acesso = await navigator.requestMIDIAccess();
      ligar();
      acesso.onstatechange = () => { ligar(); if (APP.visao === "projeto") pedirRender(); };
      toast(entradas.length ? `MIDI: ${entradas.map(e => e.name).join(", ")}` : "Nenhum aparelho MIDI encontrado.", entradas.length ? "ok" : "info");
    } catch (e) { toast("O navegador não liberou o MIDI.", "erro"); }
  }
  return { conectar, status, suportado };
})();
