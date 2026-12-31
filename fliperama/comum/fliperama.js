"use strict";
/*
 * Fliperama — peças comuns a todos os jogos da pasta.
 *
 * Cada jogo carrega este arquivo antes do seu próprio script e usa
 * window.Fliperama para: recordes no aparelho, som sintetizado,
 * tela nítida em qualquer densidade de pixels, teclado, botões de toque,
 * gesto de deslizar e o controle da partida (começar, pausar, fim).
 *
 * Nada aqui usa rede: tudo fica no navegador.
 */
(function (global) {
  const PREFIXO = "fliperama:";

  /* ---------- armazenamento ---------- */
  function ler(chave, padrao) {
    try {
      const v = global.localStorage.getItem(PREFIXO + chave);
      return v === null ? padrao : v;
    } catch (e) { return padrao; }
  }
  function gravar(chave, valor) {
    try { global.localStorage.setItem(PREFIXO + chave, String(valor)); } catch (e) { /* modo privado */ }
  }
  function recorde(jogo, modo) {
    return Number(ler("recorde:" + jogo + ":" + modo, 0)) || 0;
  }
  function salvarRecorde(jogo, modo, pontos) {
    if (pontos > recorde(jogo, modo)) { gravar("recorde:" + jogo + ":" + modo, Math.floor(pontos)); return true; }
    return false;
  }
  /* Maior recorde de um jogo somando todos os modos (usado na entrada do fliperama). */
  function melhorDoJogo(jogo) {
    let melhor = 0;
    try {
      const ls = global.localStorage;
      const alvo = PREFIXO + "recorde:" + jogo + ":";
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.indexOf(alvo) === 0) melhor = Math.max(melhor, Number(ls.getItem(k)) || 0);
      }
    } catch (e) { /* sem armazenamento */ }
    return melhor;
  }

  /* ---------- som ---------- */
  let contexto = null;
  const som = {
    ligado: ler("som", "on") !== "off",
    preparar() {
      try {
        if (!contexto) {
          const Motor = global.AudioContext || global.webkitAudioContext;
          if (!Motor) return null;
          contexto = new Motor();
        }
        if (contexto.state === "suspended" && contexto.resume) {
          const p = contexto.resume();
          if (p && p.catch) p.catch(() => {});
        }
        return contexto;
      } catch (e) { return null; }
    },
    bip(freq, duracao, onda, volume, atraso, deslize) {
      if (!som.ligado) return;
      const a = som.preparar();
      if (!a) return;
      duracao = duracao || 0.08; onda = onda || "square"; volume = volume || 0.03;
      atraso = atraso || 0; deslize = deslize || 1;
      try {
        const t = a.currentTime + atraso;
        const o = a.createOscillator(), g = a.createGain();
        o.type = onda;
        o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * deslize), t + duracao);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.012, duracao * 0.2));
        g.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
        o.connect(g); g.connect(a.destination);
        o.start(t); o.stop(t + duracao + 0.02);
      } catch (e) { /* áudio indisponível */ }
    },
    alternar() {
      som.ligado = !som.ligado;
      gravar("som", som.ligado ? "on" : "off");
      return som.ligado;
    }
  };
  function ligarBotaoSom(botao) {
    if (!botao) return;
    const pintar = () => {
      botao.textContent = som.ligado ? "🔊" : "🔇";
      botao.setAttribute("aria-pressed", String(som.ligado));
      botao.setAttribute("aria-label", som.ligado ? "Desligar som" : "Ligar som");
      botao.title = som.ligado ? "Som ligado" : "Som desligado";
    };
    botao.addEventListener("click", () => { som.preparar(); som.alternar(); pintar(); som.bip(740, 0.08, "triangle", 0.04); });
    pintar();
  }

  /* ---------- tela ---------- */
  /* Ajusta o canvas à densidade do aparelho. O jogo desenha sempre em w × h. */
  function telaNitida(canvas, w, h) {
    const dpr = Math.min(3, global.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.aspectRatio = w + " / " + h;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  /* Converte a posição do ponteiro para as coordenadas lógicas do canvas. */
  function pontoNoCanvas(canvas, evento, w, h) {
    const r = canvas.getBoundingClientRect();
    return { x: (evento.clientX - r.left) * (w / r.width), y: (evento.clientY - r.top) * (h / r.height) };
  }

  /* ---------- entrada ---------- */
  function dialogoAberto() { return !!document.querySelector("dialog[open]"); }

  /* Botões de toque com data-acao; data-repete="sim" repete enquanto o dedo fica no botão. */
  function botoesDeToque(container, aoAgir) {
    if (!container) return;
    let espera = null, repeticao = null;
    const parar = () => {
      clearTimeout(espera); clearInterval(repeticao); espera = repeticao = null;
      container.querySelectorAll(".apertado").forEach(b => b.classList.remove("apertado"));
    };
    container.querySelectorAll("[data-acao]").forEach(botao => {
      botao.addEventListener("pointerdown", e => {
        e.preventDefault(); parar();
        try { botao.setPointerCapture(e.pointerId); } catch (erro) { /* navegador antigo */ }
        botao.classList.add("apertado");
        const acao = botao.dataset.acao;
        aoAgir(acao, "inicio");
        if (botao.dataset.repete === "sim") espera = setTimeout(() => { repeticao = setInterval(() => aoAgir(acao, "repete"), 80); }, 180);
      });
      const soltar = () => { if (botao.classList.contains("apertado")) aoAgir(botao.dataset.acao, "fim"); parar(); };
      botao.addEventListener("pointerup", soltar);
      botao.addEventListener("pointercancel", soltar);
      botao.addEventListener("lostpointercapture", soltar);
      botao.addEventListener("contextmenu", e => e.preventDefault());
    });
  }

  /* Deslizar o dedo sobre um elemento: chama aoDeslizar("esquerda"|"direita"|"cima"|"baixo") ou ("toque"). */
  function deslizar(elemento, aoDeslizar, minimo) {
    if (!elemento) return;
    minimo = minimo || 24;
    let inicio = null;
    elemento.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") inicio = { x: e.clientX, y: e.clientY, t: Date.now() }; });
    elemento.addEventListener("pointerup", e => {
      if (!inicio) return;
      const dx = e.clientX - inicio.x, dy = e.clientY - inicio.y;
      const curto = Date.now() - inicio.t < 350;
      inicio = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < minimo) { if (curto) aoDeslizar("toque"); return; }
      if (Math.abs(dx) > Math.abs(dy)) aoDeslizar(dx > 0 ? "direita" : "esquerda");
      else aoDeslizar(dy > 0 ? "baixo" : "cima");
    });
    elemento.addEventListener("pointercancel", () => { inicio = null; });
  }

  /* ---------- partida ---------- */
  /*
   * Controla o ciclo de uma partida e a interface comum da página.
   * cfg = {
   *   id, nome,                     identificador do recorde e nome exibido
   *   modos: {chave:{nome, descricao}}, modo (inicial)
   *   teclas: {code: "acao"}, repetir: ["acao", ...]   teclas que podem repetir segurando
   *   preparar(modo)  monta a partida nova (chamado ao trocar de modo e ao recomeçar)
   *   passo(dt)       avança o jogo dt segundos (só durante a partida)
   *   desenhar()      pinta a tela (sempre)
   *   agir(acao, fase)  ações vindas do teclado e dos botões de toque
   *   instrucao       texto do painel antes de começar
   * }
   */
  function partida(cfg) {
    const $ = id => document.getElementById(id);
    const painel = $("painel");
    const nivelInicial = cfg.nivelInicial === undefined ? 1 : cfg.nivelInicial;
    const ctl = {
      fase: "menu",
      modo: cfg.modo || Object.keys(cfg.modos)[0],
      pontos: 0,
      nivel: nivelInicial,
      recorde: 0,
      novoRecorde: false,
      somar(n) { ctl.pontos += n; atualizarPlacar(); },
      definirNivel(n) { ctl.nivel = n; atualizarPlacar(); },
      aviso(texto) {
        const alvo = $("aviso");
        if (!alvo) return;
        alvo.textContent = texto;
        alvo.classList.remove("piscar"); void alvo.offsetWidth; alvo.classList.add("piscar");
      },
      mostrarPainel(etiqueta, titulo, texto, botao) {
        $("painelEtiqueta").textContent = etiqueta;
        $("painelTitulo").textContent = titulo;
        $("painelTexto").textContent = texto;
        $("painelBotao").textContent = botao;
        painel.hidden = false;
        setTimeout(() => { try { $("painelBotao").focus({ preventScroll: true }); } catch (e) { /* foco opcional */ } }, 0);
      },
      comecar() {
        som.preparar();
        if (ctl.fase === "pausado") { ctl.fase = "jogando"; painel.hidden = true; pintarPausa(); som.bip(620, 0.08, "triangle"); return; }
        ctl.pontos = 0; ctl.nivel = nivelInicial; ctl.novoRecorde = false;
        cfg.preparar(ctl.modo);
        ctl.fase = "jogando"; painel.hidden = true;
        atualizarPlacar(); pintarPausa();
        som.bip(660, 0.08, "triangle"); som.bip(990, 0.1, "triangle", 0.03, 0.08);
      },
      pausar() {
        if (ctl.fase === "jogando") {
          ctl.fase = "pausado";
          ctl.mostrarPainel(cfg.nome.toUpperCase(), "Pausa", "Sua partida está guardada. Toque para continuar.", "▶ Continuar");
        } else if (ctl.fase === "pausado") ctl.comecar();
        pintarPausa();
      },
      terminar(titulo, texto, venceu) {
        if (ctl.fase !== "jogando") return;
        ctl.fase = "fim";
        ctl.novoRecorde = salvarRecorde(cfg.id, ctl.modo, ctl.pontos);
        ctl.recorde = recorde(cfg.id, ctl.modo);
        atualizarPlacar(); pintarPausa();
        const linhaRecorde = ctl.novoRecorde ? " Novo recorde!" : " Recorde: " + formatar(ctl.recorde) + ".";
        ctl.mostrarPainel(venceu ? "Missão cumprida" : "Fim de partida", titulo, texto + " Pontos: " + formatar(ctl.pontos) + "." + linhaRecorde, "↻ Jogar de novo");
        if (ctl.novoRecorde) { som.bip(880, 0.12, "triangle", 0.04); som.bip(1175, 0.12, "triangle", 0.04, 0.12); som.bip(1568, 0.2, "triangle", 0.04, 0.24); }
        else som.bip(venceu ? 880 : 170, 0.3, "triangle", 0.045);
      },
      trocarModo(modo) {
        if (!cfg.modos[modo]) return;
        ctl.modo = modo; ctl.fase = "menu"; ctl.pontos = 0; ctl.nivel = nivelInicial;
        gravar("modo:" + cfg.id, modo);
        document.querySelectorAll("[data-modo]").forEach(b => {
          const ativo = b.dataset.modo === modo;
          b.classList.toggle("ativo", ativo);
          b.setAttribute("aria-pressed", String(ativo));
        });
        const descricao = $("modoDescricao");
        if (descricao) descricao.textContent = cfg.modos[modo].descricao;
        cfg.preparar(modo);
        atualizarPlacar(); pintarPausa();
        ctl.mostrarPainel(cfg.nome.toUpperCase() + " · " + cfg.modos[modo].nome, "Pronto?", cfg.instrucao, "▶ Começar");
      }
    };

    function formatar(n) { return Math.floor(n).toLocaleString("pt-BR"); }
    function atualizarPlacar() {
      ctl.recorde = Math.max(recorde(cfg.id, ctl.modo), ctl.pontos);
      if ($("pontos")) $("pontos").textContent = formatar(ctl.pontos);
      if ($("recorde")) $("recorde").textContent = formatar(ctl.recorde);
      if ($("nivel")) $("nivel").textContent = ctl.nivel;
    }
    function pintarPausa() {
      const b = $("btnPausa");
      if (!b) return;
      b.textContent = ctl.fase === "pausado" ? "▶ Continuar" : "Ⅱ Pausar";
      b.disabled = ctl.fase !== "jogando" && ctl.fase !== "pausado";
    }
    function agir(acao, fase) {
      if (acao === "pausa") { if (fase !== "fim") ctl.pausar(); return; }
      if (ctl.fase !== "jogando") {
        if (fase === "inicio" && (ctl.fase === "menu" || ctl.fase === "fim") && cfg.iniciaCom && cfg.iniciaCom.includes(acao)) ctl.comecar();
        else return;
      }
      cfg.agir(acao, fase || "inicio");
    }

    /* teclado */
    const repetir = new Set(cfg.repetir || []);
    document.addEventListener("keydown", e => {
      if (dialogoAberto() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyP" || e.code === "Escape") { e.preventDefault(); ctl.pausar(); return; }
      if ((e.code === "Enter" || e.code === "NumpadEnter") && ctl.fase !== "jogando") {
        if (document.activeElement && document.activeElement.tagName === "BUTTON" && document.activeElement !== $("painelBotao")) return;
        e.preventDefault(); ctl.comecar(); return;
      }
      const acao = cfg.teclas[e.code];
      if (!acao) return;
      e.preventDefault();
      if (e.repeat && !repetir.has(acao)) return;
      agir(acao, e.repeat ? "repete" : "inicio");
    });
    document.addEventListener("keyup", e => {
      const acao = cfg.teclas[e.code];
      if (acao && ctl.fase === "jogando") cfg.agir(acao, "fim");
    });

    botoesDeToque(document.querySelector(".fp-controles"), agir);
    $("painelBotao").addEventListener("click", () => ctl.comecar());
    if ($("btnPausa")) $("btnPausa").addEventListener("click", () => ctl.pausar());
    if ($("btnReiniciar")) $("btnReiniciar").addEventListener("click", () => { ctl.fase = "menu"; ctl.comecar(); });
    document.querySelectorAll("[data-modo]").forEach(b => b.addEventListener("click", () => ctl.trocarModo(b.dataset.modo)));
    ligarBotaoSom($("btnSom"));
    const ajuda = $("ajuda");
    if (ajuda && $("btnAjuda")) {
      $("btnAjuda").addEventListener("click", () => { if (ctl.fase === "jogando") ctl.pausar(); ajuda.showModal(); });
      ajuda.querySelectorAll("[data-fechar]").forEach(b => b.addEventListener("click", () => ajuda.close()));
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden && ctl.fase === "jogando") ctl.pausar(); });
    global.addEventListener("blur", () => { if (ctl.fase === "jogando") ctl.pausar(); });

    /* laço principal: passo fixo para a física ficar igual em telas de 60 e 120 Hz */
    let anterior = 0, acumulado = 0;
    const PASSO = 1 / 120;
    function quadro(agora) {
      const dt = anterior ? Math.min(0.1, (agora - anterior) / 1000) : 0;
      anterior = agora;
      if (ctl.fase === "jogando") {
        acumulado += dt;
        while (acumulado >= PASSO && ctl.fase === "jogando") { cfg.passo(PASSO); acumulado -= PASSO; }
      } else acumulado = 0;
      cfg.desenhar(dt);
      global.requestAnimationFrame(quadro);
    }

    const salvo = ler("modo:" + cfg.id, ctl.modo);
    ctl.trocarModo(cfg.modos[salvo] ? salvo : ctl.modo);
    global.requestAnimationFrame(quadro);
    ctl.atualizarPlacar = atualizarPlacar;
    return ctl;
  }

  /* ---------- desenho ---------- */
  /* Bloco com brilho neon, usado por vários jogos. */
  function bloco(ctx, x, y, tamanho, cor, opacidade) {
    ctx.save();
    ctx.globalAlpha = opacidade === undefined ? 1 : opacidade;
    ctx.shadowColor = cor; ctx.shadowBlur = tamanho * 0.3;
    ctx.fillStyle = cor;
    const m = Math.max(1, tamanho * 0.05);
    ctx.fillRect(x + m, y + m, tamanho - 2 * m, tamanho - 2 * m);
    ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(x, y, x + tamanho, y + tamanho);
    g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(0.35, "rgba(255,255,255,.08)"); g.addColorStop(1, "rgba(0,0,0,.42)");
    ctx.fillStyle = g;
    ctx.fillRect(x + m * 2.5, y + m * 2.5, tamanho - m * 5, tamanho - m * 5);
    ctx.restore();
  }

  function aleatorio(min, max) { return min + Math.random() * (max - min); }

  /* Instala o service worker (funciona sem internet). Só em http/https. */
  function registrarOffline() {
    try {
      if (!global.navigator || !("serviceWorker" in global.navigator)) return;
      if (!/^https?:$/.test(global.location.protocol)) return;
      const script = global.document && global.document.currentScript;
      const base = script && script.src ? script.src : global.location.href;
      const endereco = new URL("../sw.js", base);
      global.addEventListener("load", () => {
        global.navigator.serviceWorker.register(endereco.href, { scope: new URL("./", endereco).href }).catch(() => {});
      });
    } catch (e) { /* sem suporte */ }
  }
  if (global.document) registrarOffline();

  global.Fliperama = {
    ler, gravar, recorde, salvarRecorde, melhorDoJogo,
    som, ligarBotaoSom, telaNitida, pontoNoCanvas,
    botoesDeToque, deslizar, partida, bloco, aleatorio
  };
})(typeof window !== "undefined" ? window : globalThis);
