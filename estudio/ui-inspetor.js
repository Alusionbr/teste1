"use strict";
/*
 * ui-inspetor.js — painel de ajustes da faixa selecionada: instrumento
 * (som, afinação, envelope ou parâmetros do synth) e efeitos do canal.
 * No celular vira uma gaveta que sobe de baixo.
 */
(() => {
  let assinatura = "";

  // Ajuste contínuo: junta no desfazer e não redesenha a tela (só o áudio).
  function ajustar(f, rotulo, caminho, valor) {
    editar(rotulo, p => {
      const alvo = MODEL.acharFaixa(p, f.id); if (!alvo) return;
      const partes = caminho.split(".");
      let o = alvo; for (const k of partes.slice(0, -1)) o = o[k] = o[k] || {};
      o[partes[partes.length - 1]] = valor;
    }, { chave: `${f.id}:${caminho}`, leve: true });
  }
  const ctl = (f, rotulo, caminho, min, max, formato, extra = {}) => {
    const val = caminho.split(".").reduce((o, k) => (o ? o[k] : undefined), f);
    return deslizante({ rotulo, valor: val ?? min, min, max, formato, cor: f.cor, aoMudar: v => ajustar(f, rotulo, caminho, v), ...extra });
  };

  function secInstrumento(f) {
    const sec = h("div", { class: "sec" }, h("h3", {}, "Instrumento"));
    if (f.tipo === "bateria" || f.tipo === "sampler") {
      sec.append(h("button", { class: "btn escolher-som", onclick: () => escolherSom(f) }, h("span", {}, SONS.nome(f.som)), h("span", { class: "dica" }, "trocar ›")));
      sec.append(h("div", { class: "linha", style: { marginTop: "8px" } },
        h("button", { class: "btn mini", onclick: () => ENGINE.previa(f.id, f.tipo === "sampler" ? f.raiz : 60) }, "▶ Ouvir"),
        f.som && f.som.startsWith("u-") ? h("button", { class: "btn mini", onclick: () => EDITOR.abrir(f.som) }, "Editar onda") : null,
        f.som && !f.som.startsWith("u-") ? h("button", { class: "btn mini", onclick: () => EDITOR.abrir(f.som) }, "Abrir no editor") : null));
      const g = h("div", { class: "grupo-controles", style: { marginTop: "10px" } });
      g.append(ctl(f, "Afinação", "ajustes.afinacao", -24, 24, fmt.st, { passo: 1 }));
      g.append(ctl(f, "Ataque", "ajustes.ataque", 0, 0.5, fmt.seg, { passo: 0.001 }));
      g.append(ctl(f, "Início do som", "ajustes.inicio", 0, 0.95, fmt.pct));
      g.append(ctl(f, "Fim do som", "ajustes.fim", 0.05, 1, fmt.pct));
      if (f.tipo === "sampler") {
        g.append(ctl(f, "Soltura", "ajustes.liberacao", 0.005, 2, fmt.seg, { passo: 0.005 }));
        g.append(ctl(f, "Deslize (glide)", "ajustes.glide", 0, 1, fmt.pct));
      }
      sec.append(g);
      const linha = h("div", { class: "linha", style: { marginTop: "8px" } },
        interruptor("Invertido", f.ajustes.reverso, v => ajustar(f, "Inverter", "ajustes.reverso", v)));
      if (f.tipo === "bateria") {
        linha.append(h("label", {}, "Grupo de corte", seletor([[0, "Nenhum"], [1, "1"], [2, "2"], [3, "3"], [4, "4"]], f.ajustes.corte, v => ajustar(f, "Grupo de corte", "ajustes.corte", +v), "Grupo de corte")));
      } else {
        const raiz = h("label", {}, "Nota do som", seletor(Array.from({ length: 73 }, (_, k) => [k + 24, THEORY.nomeNota(k + 24)]), f.raiz, v => ajustar(f, "Nota do som", "raiz", +v), "Nota em que o som foi gravado"));
        linha.append(raiz);
      }
      sec.append(linha);
      if (f.tipo === "bateria") sec.append(h("p", { class: "dica" }, "Grupo de corte: um som corta o outro do mesmo grupo (ex.: chimbal fechado corta o aberto)."));
      if (f.tipo === "sampler") sec.append(h("p", { class: "dica" }, "Deslize: com notas encostadas, o som escorrega de uma nota para a outra — o famoso 808 deslizando."));
    } else if (f.tipo === "synth") {
      const s = f.synth || INSTR.presetDe(f.preset) || INSTR.presetDe("Pluck");
      sec.append(h("div", { class: "linha" },
        h("label", {}, "Timbre", seletor(Object.keys(INSTR.PRESETS), f.preset, v => editar("Trocar timbre", p => { const a = MODEL.acharFaixa(p, f.id); a.preset = v; a.synth = INSTR.presetDe(v); }), "Timbre")),
        h("button", { class: "btn mini", onclick: () => ENGINE.previa(f.id, 60) }, "▶ Ouvir")));
      const formas = [["sine", "Senoide"], ["triangle", "Triângulo"], ["sawtooth", "Serra"], ["square", "Quadrada"]];
      const synth = (rotulo, k, min, max, formato, extra) => {
        const val = k.split(".").reduce((o, x) => (o ? o[x] : undefined), s);
        return deslizante({ rotulo, valor: val ?? min, min, max, formato, cor: f.cor, aoMudar: v => ajustar(f, rotulo, "synth." + k, v), ...extra });
      };
      if (!f.synth) f.synth = s; // faixa antiga só com o nome do timbre: passa a guardar os parâmetros
      const g1 = h("div", { class: "grupo-controles", style: { marginTop: "10px" } },
        h("label", { class: "controle" }, "Oscilador 1", seletor(formas, s.osc1.forma, v => ajustar(f, "Forma", "synth.osc1.forma", v))),
        h("label", { class: "controle" }, "Oscilador 2", seletor(formas, s.osc2.forma, v => ajustar(f, "Forma", "synth.osc2.forma", v))),
        synth("Volume osc 1", "osc1.nivel", 0, 1, fmt.pct), synth("Volume osc 2", "osc2.nivel", 0, 1, fmt.pct),
        synth("Oitava osc 2", "osc2.oitava", -2, 2, v => (v > 0 ? "+" : "") + v, { passo: 1 }), synth("Desafinar osc 2", "osc2.desafina", -50, 50, v => Math.round(v) + " ct", { passo: 1 }),
        synth("Sub grave", "sub", 0, 1, fmt.pct), synth("Ruído", "ruido", 0, 0.5, fmt.pct),
        synth("FM (metálico)", "fm", 0, 1.5, fmt.pct), synth("Volume", "ganho", 0, 1, fmt.pct));
      const g2 = h("div", { class: "sec" }, h("h3", {}, "Filtro"), h("div", { class: "grupo-controles" },
        h("label", { class: "controle" }, "Tipo", seletor([["lowpass", "Passa-baixa"], ["highpass", "Passa-alta"], ["bandpass", "Passa-banda"]], s.filtro.tipo, v => ajustar(f, "Filtro", "synth.filtro.tipo", v))),
        synth("Corte", "filtro.freq", 40, 18000, fmt.hz, { escala: "log" }), synth("Ressonância", "filtro.q", 0.1, 18, v => v.toFixed(1)), synth("Envelope", "filtro.env", 0, 1, fmt.pct),
        synth("Env. queda", "fenv.d", 0.01, 2, fmt.seg), synth("Env. sustentação", "fenv.s", 0, 1, fmt.pct)));
      const g3 = h("div", { class: "sec" }, h("h3", {}, "Envelope de volume"), h("div", { class: "grupo-controles" },
        synth("Ataque", "amp.a", 0.001, 2, fmt.seg), synth("Queda", "amp.d", 0.01, 3, fmt.seg),
        synth("Sustentação", "amp.s", 0, 1, fmt.pct), synth("Soltura", "amp.r", 0.01, 3, fmt.seg)));
      const g4 = h("div", { class: "sec" }, h("h3", {}, "Movimento"), h("div", { class: "grupo-controles" },
        h("label", { class: "controle" }, "LFO em", seletor([["nenhum", "Nada"], ["filtro", "Filtro"], ["tom", "Tom (vibrato)"], ["volume", "Volume (tremolo)"]], s.lfo.alvo, v => ajustar(f, "LFO", "synth.lfo.alvo", v))),
        synth("Velocidade LFO", "lfo.vel", 0.05, 12, v => v.toFixed(2) + " Hz", { escala: "log" }), synth("Intensidade LFO", "lfo.prof", 0, 1, fmt.pct),
        synth("Glide", "glide", 0, 0.5, fmt.seg)),
        h("div", { class: "linha", style: { marginTop: "8px" } }, interruptor("Monofônico (uma nota por vez)", s.mono, v => ajustar(f, "Mono", "synth.mono", v))));
      sec.append(g1, g2, g3, g4);
    } else {
      const n = APP.proj.clipes.filter(c => c.faixaId === f.id);
      sec.append(h("p", { class: "dica" }, n.length ? `${n.length} clipe(s) de áudio no arranjo.` : "Grave com o botão ● (ou importe um áudio na aba Sons e use “Pôr no arranjo”). Os clipes aparecem no Arranjo."));
      sec.append(h("button", { class: "btn", onclick: () => mostrarVisao("arranjo") }, "Ver no arranjo"));
    }
    return sec;
  }

  function secMix(f) {
    const m = f.mix;
    const sec = h("div", { class: "sec" }, h("h3", {}, "Mixer e efeitos"));
    sec.append(h("div", { class: "grupo-controles" },
      ctl(f, "Volume", "mix.volume", 0, 1.5, fmt.pct), ctl(f, "Pan", "mix.pan", -1, 1, fmt.pan),
      ctl(f, "Eco", "mix.eco", 0, 1, fmt.pct), ctl(f, "Reverb", "mix.reverb", 0, 1, fmt.pct),
      ctl(f, "Saturação", "mix.drive", 0, 1, fmt.pct), ctl(f, "Chorus", "mix.chorus", 0, 1, fmt.pct),
      ctl(f, "Bitcrusher", "mix.bitcrusher", 0, 1, fmt.pct), ctl(f, "Delay ping-pong", "mix.pingpong", 0, 1, fmt.pct), ctl(f, "Sidechain (abaixar)", "mix.duck", 0, 1, fmt.pct)));
    sec.append(h("div", { class: "sec" }, h("h3", {}, "Equalizador"), h("div", { class: "grupo-controles tres" },
      ctl(f, "Grave", "mix.eq.grave", -18, 18, fmt.db, { passo: 0.5 }), ctl(f, "Médio", "mix.eq.medio", -18, 18, fmt.db, { passo: 0.5 }), ctl(f, "Agudo", "mix.eq.agudo", -18, 18, fmt.db, { passo: 0.5 }))));
    sec.append(h("div", { class: "sec" }, h("h3", {}, "Filtro do canal"), h("div", { class: "grupo-controles" },
      h("label", { class: "controle" }, "Tipo", seletor([["lowpass", "Passa-baixa"], ["highpass", "Passa-alta"], ["bandpass", "Passa-banda"]], m.filtro.tipo, v => editar("Filtro", p => { const a = MODEL.acharFaixa(p, f.id).mix.filtro; a.tipo = v; a.freq = v === "highpass" ? 20 : v === "bandpass" ? 1000 : 20000; }))),
      ctl(f, "Corte", "mix.filtro.freq", 20, 20000, fmt.hz, { escala: "log" }), ctl(f, "Ressonância", "mix.filtro.q", 0.1, 18, v => v.toFixed(1)))));
    sec.append(h("div", { class: "linha", style: { marginTop: "10px" } },
      interruptor("Esta faixa comanda o sidechain", m.fonteDuck, v => editar("Fonte do sidechain", p => { MODEL.acharFaixa(p, f.id).mix.fonteDuck = v; }))));
    sec.append(h("p", { class: "dica" }, "Sidechain: marque o kick como quem comanda e aumente “abaixar” no baixo ou no pad — eles respiram a cada batida."));
    return sec;
  }

  function secAcoes(f) {
    const i = APP.proj.faixas.indexOf(f);
    return h("div", { class: "sec linha" },
      h("button", { class: "btn mini", disabled: i === 0, onclick: () => editar("Mover faixa", p => { const k = p.faixas.findIndex(x => x.id === f.id); p.faixas.splice(k - 1, 0, p.faixas.splice(k, 1)[0]); }) }, "↑ Subir"),
      h("button", { class: "btn mini", disabled: i === APP.proj.faixas.length - 1, onclick: () => editar("Mover faixa", p => { const k = p.faixas.findIndex(x => x.id === f.id); p.faixas.splice(k + 1, 0, p.faixas.splice(k, 1)[0]); }) }, "↓ Descer"),
      h("button", { class: "btn mini", onclick: () => duplicarFaixa(f) }, "Duplicar"),
      h("button", { class: "btn mini perigo", onclick: async () => { if (await confirmar(`Apagar a faixa “${f.nome}” e tudo o que ela toca em todos os padrões?`, "Apagar", true)) { editar("Apagar faixa", p => MODEL.removerFaixa(p, f.id), { tudo: true }); APP.faixaSel = null; } } }, "Apagar"));
  }
  function duplicarFaixa(f) {
    editar("Duplicar faixa", p => {
      const c = JSON.parse(JSON.stringify(MODEL.acharFaixa(p, f.id)));
      c.id = MODEL.uid("f"); c.nome = f.nome + " (cópia)"; c.papel = "";
      p.faixas.splice(p.faixas.findIndex(x => x.id === f.id) + 1, 0, c);
      for (const pd of p.padroes) {
        if (pd.celulas[f.id]) pd.celulas[c.id] = JSON.parse(JSON.stringify(pd.celulas[f.id]));
        if (pd.notas[f.id]) pd.notas[c.id] = JSON.parse(JSON.stringify(pd.notas[f.id]));
      }
      APP.faixaSel = c.id;
    }, { tudo: true });
  }

  // Escolha de som: lista da biblioteca com prévia; filtra por tipo.
  async function escolherSom(f) {
    const busca = h("input", { type: "search", placeholder: "Procurar som…", "aria-label": "Procurar som" });
    const lista = h("div", { class: "lista-sons" });
    const todos = () => [
      ...SONS.usuario.map(s => ({ ...s, grupo: "Meus sons", cor: "#22e3a5" })),
      ...SONS.catalogo.pacotes.flatMap(p => p.sons.map(s => ({ ...s, grupo: p.nome, cor: p.cor }))),
    ];
    const desenhar = () => {
      const q = busca.value.trim().toLowerCase();
      lista.innerHTML = "";
      for (const s of todos()) {
        if (q && !(s.nome + " " + s.grupo).toLowerCase().includes(q)) continue;
        if (f.tipo === "sampler" && s.tipo === "textura") continue;
        lista.append(h("div", { class: "som", style: { "--cor": s.cor } },
          h("button", { class: "play", type: "button", "aria-label": "Ouvir " + s.nome, onclick: () => ENGINE.previaSom(s.id) }, h("svg", { viewBox: "0 0 24 24", html: '<path d="M7 4.5v15l12-7.5z"/>' })),
          h("div", { class: "info" }, h("b", {}, s.nome), h("small", {}, s.grupo + (s.tipo === "nota" ? " · afinado" : ""))),
          h("button", { class: "btn mini primario", type: "button", onclick: () => {
            fecharDialogo();
            editar("Trocar som", p => {
              const a = MODEL.acharFaixa(p, f.id); a.som = s.id;
              if (a.tipo === "sampler" && s.raiz != null) a.raiz = s.raiz;
              if (a.nome.match(/^(Bateria|Sampler)( \d+)?$/)) a.nome = s.nome;
            });
            SONS.buffer(s.id).then(() => ENGINE.previa(f.id, f.tipo === "sampler" ? (s.raiz ?? 60) : 60)).catch(() => {});
          } }, "Usar")));
      }
      if (!lista.children.length) lista.append(h("p", { class: "dica" }, "Nenhum som com esse nome."));
    };
    busca.addEventListener("input", desenhar);
    desenhar();
    await abrirDialogo({ titulo: `Som de “${f.nome}”`, corpo: h("div", {}, busca, h("div", { style: { height: "10px" } }), lista), largo: true });
  }

  function secProjeto() {
    const p = APP.proj;
    return h("div", {},
      h("div", { class: "insp-tipo" }, "Nenhuma faixa selecionada"),
      h("p", { class: "dica" }, "Toque no nome de uma faixa para ajustar som, volume e efeitos."),
      h("div", { class: "linha" }, h("button", { class: "btn primario", onclick: novaFaixaDialogo }, "+ Nova faixa"), h("button", { class: "btn", onclick: () => UI.abrirGerador() }, "✦ Gerar ideia")),
      h("div", { class: "sec" }, h("h3", {}, "Saída (master)"), h("div", { class: "grupo-controles" },
        deslizante({ rotulo: "Volume final", valor: p.master.volume, min: 0, max: 1.2, formato: fmt.pct, aoMudar: v => editar("Volume master", q => { q.master.volume = v; }, { chave: "master.volume", leve: true }) }),
        deslizante({ rotulo: "Cola (compressão)", valor: p.master.cola, min: 0, max: 1, formato: fmt.pct, aoMudar: v => editar("Cola", q => { q.master.cola = v; }, { chave: "master.cola", leve: true }) }))),
      h("div", { class: "linha", style: { marginTop: "8px" } }, interruptor("Limitador (evita estourar)", p.master.limitador, v => editar("Limitador", q => { q.master.limitador = v; }, { leve: true }))));
  }

  function render() {
    const box = $("#inspetor"), f = faixaSel();
    const nova = (f ? JSON.stringify(f) + APP.proj.clipes.length : "proj" + JSON.stringify(APP.proj.master)) + SONS.usuario.length;
    if (nova === assinatura) return;
    assinatura = nova;
    const rol = box.scrollTop;
    box.innerHTML = "";
    const fechar = h("button", { class: "btn mini fechar-insp", onclick: () => box.classList.remove("aberto") }, "Fechar");
    if (!f) { box.append(h("div", { class: "insp-cab" }, h("b", { style: { flex: 1 } }, "Ajustes"), fechar), secProjeto()); return; }
    const nome = h("input", { type: "text", value: f.nome, maxlength: 40, "aria-label": "Nome da faixa" });
    nome.addEventListener("change", () => editar("Renomear faixa", p => { MODEL.acharFaixa(p, f.id).nome = nome.value.trim() || f.nome; }));
    const cor = h("input", { type: "color", value: f.cor, "aria-label": "Cor da faixa" });
    cor.addEventListener("change", () => editar("Cor", p => { MODEL.acharFaixa(p, f.id).cor = cor.value; }));
    box.append(h("div", { class: "insp-cab" }, cor, nome, fechar), h("div", { class: "insp-tipo" }, ROTULO_TIPO[f.tipo]), secInstrumento(f), secMix(f), secAcoes(f));
    box.scrollTop = rol;
  }
  UI.telas.inspetor = { render, forcar: () => { assinatura = ""; render(); } };
  UI.escolherSom = escolherSom;
})();
