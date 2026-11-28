"use strict";
/*
 * ui-mixer.js — mesa de som: um canal por faixa (volume, pan, envios,
 * mudo/solo e medidor) e o master com espectro.
 */
(() => {
  const tela = $("#v-mixer");
  let medidores = [], espectro = null, quadro = 0;

  function canal(f) {
    const m = f.mix;
    const med = h("div", { class: "medidor" }, h("i"));
    const fader = h("input", { type: "range", class: "fader", min: 0, max: 150, value: Math.round(m.volume * 100), "aria-label": "Volume de " + f.nome });
    fader.style.setProperty("--cor", f.cor);
    const pinta = () => fader.style.setProperty("--p", (fader.value / 150) * 100 + "%");
    pinta();
    const val = h("output", { class: "dica" }, fmt.pct(m.volume));
    fader.addEventListener("input", () => { pinta(); val.textContent = fader.value + "%"; editar("Volume", p => { MODEL.acharFaixa(p, f.id).mix.volume = fader.value / 100; }, { chave: f.id + ":vol", leve: true }); });
    medidores.push({ el: med.firstChild, id: f.id });
    const leve = (rotulo, k, min, max, formato) => deslizante({ rotulo, valor: m[k], min, max, formato, cor: f.cor, aoMudar: v => editar(rotulo, p => { MODEL.acharFaixa(p, f.id).mix[k] = v; }, { chave: f.id + ":" + k, leve: true }) });
    return h("div", { class: "canal" + (f.id === APP.faixaSel ? " sel" : ""), style: { "--cor": f.cor } },
      h("button", { class: "nome", title: "Ajustes e efeitos", onclick: () => selecionarFaixa(f.id, true) }, f.nome),
      h("div", { class: "mini" }, leve("Pan", "pan", -1, 1, fmt.pan)),
      h("div", { class: "fader-area" }, fader, med),
      val,
      h("div", { class: "linha" },
        h("button", { class: "ms m", "aria-pressed": String(m.mudo), onclick: () => editar("Mudo", p => { const a = MODEL.acharFaixa(p, f.id); a.mix.mudo = !a.mix.mudo; }) }, "M"),
        h("button", { class: "ms s", "aria-pressed": String(m.solo), onclick: () => editar("Solo", p => { const a = MODEL.acharFaixa(p, f.id); a.mix.solo = !a.mix.solo; }) }, "S")),
      h("div", { class: "mini" }, leve("Eco", "eco", 0, 1, fmt.pct), leve("Reverb", "reverb", 0, 1, fmt.pct)),
      h("button", { class: "btn mini", onclick: () => selecionarFaixa(f.id, true) }, "Efeitos"));
  }
  function master() {
    const p = APP.proj;
    const med = h("div", { class: "medidor" }, h("i"));
    medidores.push({ el: med.firstChild, id: "master" });
    const fader = h("input", { type: "range", class: "fader", min: 0, max: 120, value: Math.round(p.master.volume * 100), "aria-label": "Volume final" });
    const pinta = () => fader.style.setProperty("--p", (fader.value / 120) * 100 + "%");
    pinta();
    fader.addEventListener("input", () => pinta() || editar("Volume master", q => { q.master.volume = fader.value / 100; }, { chave: "master.volume", leve: true }));
    espectro = h("canvas", { class: "espectro", width: 200, height: 70 });
    return h("div", { class: "canal master" },
      h("b", { class: "nome" }, "MASTER"),
      espectro,
      h("div", { class: "fader-area" }, fader, med),
      h("div", { class: "mini" }, deslizante({ rotulo: "Cola", valor: p.master.cola, min: 0, max: 1, formato: fmt.pct, aoMudar: v => editar("Cola", q => { q.master.cola = v; }, { chave: "master.cola", leve: true }) })),
      interruptor("Limitador", p.master.limitador, v => editar("Limitador", q => { q.master.limitador = v; }, { leve: true })));
  }
  function render() {
    tela.innerHTML = "";
    medidores = [];
    const p = APP.proj;
    tela.append(h("div", { class: "barra" }, h("div", { class: "titulo-visao" }, h("h1", {}, "Mixer")), h("span", { class: "dica" }, "Os medidores andam com a música tocando. “Efeitos” abre EQ, filtro, saturação e sidechain da faixa.")));
    if (!p.faixas.length) { tela.append(h("div", { class: "vazio" }, h("strong", {}, "Sem faixas"), "Crie faixas na aba Batida.")); return; }
    tela.append(h("div", { class: "mixer" }, ...p.faixas.map(canal), master()));
  }
  const dados = new Uint8Array(1024), amostras = new Map(); // tamanho → buffer reaproveitado
  function nivel(an) {
    if (!an) return 0;
    if (!amostras.has(an.fftSize)) amostras.set(an.fftSize, new Float32Array(an.fftSize));
    const b = amostras.get(an.fftSize);
    an.getFloatTimeDomainData(b);
    let pico = 0; for (let i = 0; i < b.length; i++) pico = Math.max(pico, Math.abs(b[i]));
    return pico;
  }
  function animar() {
    if (APP.visao !== "mixer" || !ENGINE.analisador) return;
    quadro++;
    for (const m of medidores) {
      const pk = nivel(m.id === "master" ? ENGINE.analisador : ENGINE.medidor(m.id));
      const db = pk > 0 ? 20 * Math.log10(pk) : -60;
      const alvo = clamp((db + 48) / 48, 0, 1);
      const atual = +m.el.dataset.v || 0, v = alvo > atual ? alvo : atual * 0.9 + alvo * 0.1;
      m.el.dataset.v = v; m.el.style.height = v * 100 + "%";
    }
    if (espectro && quadro % 2 === 0) {
      const an = ENGINE.analisador; an.getByteFrequencyData(dados);
      const g = espectro.getContext("2d"), W = espectro.width, H = espectro.height;
      g.clearRect(0, 0, W, H);
      const barras = 40;
      for (let k = 0; k < barras; k++) {
        const i0 = Math.floor(Math.pow(k / barras, 2) * 400) + 1, i1 = Math.floor(Math.pow((k + 1) / barras, 2) * 400) + 2;
        let m = 0; for (let i = i0; i < i1; i++) m = Math.max(m, dados[i]);
        const y = (m / 255) * H;
        g.fillStyle = `hsl(${255 - k * 3} 90% ${55 + k / 2}%)`;
        g.fillRect(k * (W / barras), H - y, W / barras - 1.5, y);
      }
    }
  }
  UI.telas.mixer = { render, animar };
})();
