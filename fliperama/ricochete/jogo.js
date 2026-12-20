"use strict";
/* Ricochete — tela, controles e efeitos. A física fica em nucleo.js. */
(function () {
  const F = window.Fliperama, N = window.RicocheteNucleo;
  const canvas = document.getElementById("tela");
  const ctx = F.telaNitida(canvas, N.L, N.A);
  const CORES = { 1: "#3fe0ff", 2: "#b06bff", 3: "#ff8a3d" };

  let estado = N.criar({ modo: "campanha" });
  const entrada = { esquerda: false, direita: false, alvoX: null };
  let faiscas = [], relogio = 0, tremor = 0, mostradorFase = 0;

  const modos = {};
  Object.keys(N.MODOS).forEach(k => { modos[k] = { nome: N.MODOS[k].nome, descricao: N.MODOS[k].descricao }; });

  const ctl = F.partida({
    id: "ricochete",
    nome: "Ricochete",
    modos,
    modo: "campanha",
    instrucao: "Arraste o dedo (ou o mouse) para mover a raquete e toque para lançar a bola. Quebre todos os tijolos.",
    teclas: { ArrowLeft: "esquerda", ArrowRight: "direita", KeyA: "esquerda", KeyD: "direita", Space: "lancar", ArrowUp: "lancar", KeyW: "lancar" },
    repetir: [],
    iniciaCom: ["lancar"],
    preparar(modo) {
      estado = N.criar({ modo });
      faiscas = []; tremor = 0; mostradorFase = 2.2;
      entrada.esquerda = entrada.direita = false; entrada.alvoX = null;
    },
    passo(dt) {
      const nivelAntes = estado.fase;
      const eventos = N.passo(estado, dt, entrada);
      for (const ev of eventos) tratar(ev);
      if (estado.pontos !== ctl.pontos) { ctl.pontos = estado.pontos; ctl.atualizarPlacar(); }
      if (estado.fase !== nivelAntes) { ctl.definirNivel(estado.fase + 1); }
      if (estado.acabou) ctl.terminar("Fim de jogo", "As bolas acabaram na fase " + (estado.fase + 1) + ".", false);
    },
    agir(acao, fase) {
      if (acao === "lancar") { if (fase === "inicio" && N.lancar(estado)) F.som.bip(520, 0.06, "square", 0.025); return; }
      if (acao === "esquerda" || acao === "direita") { entrada.alvoX = null; entrada[acao] = fase !== "fim"; }
    },
    desenhar(dt) { relogio += dt; desenhar(dt); }
  });

  function tratar(ev) {
    if (ev.tipo === "parede") F.som.bip(240, 0.03, "square", 0.012);
    else if (ev.tipo === "raquete") F.som.bip(330, 0.05, "square", 0.025);
    else if (ev.tipo === "metal") F.som.bip(160, 0.05, "sawtooth", 0.02);
    else if (ev.tipo === "tijolo") F.som.bip(520, 0.04, "square", 0.02);
    else if (ev.tipo === "quebrou") {
      F.som.bip(600 + Math.min(900, ev.combo * 45), 0.06, "triangle", 0.03);
      explodir(ev.x, ev.y, CORES[ev.max] || "#fff", 16);
      if (ev.combo > 0 && ev.combo % 5 === 0) ctl.aviso("SEQUÊNCIA ×" + ev.combo);
    } else if (ev.tipo === "poder") {
      ctl.aviso(N.PODERES[ev.poder].nome);
      F.som.bip(880, 0.08, "triangle", 0.035); F.som.bip(1320, 0.1, "triangle", 0.035, 0.07);
    } else if (ev.tipo === "perdeu") {
      tremor = 0.3;
      if (navigator.vibrate) navigator.vibrate(90);
      F.som.bip(200, 0.25, "sawtooth", 0.035, 0, 0.5);
      if (estado.vidas > 0) ctl.aviso(estado.vidas === 1 ? "ÚLTIMA BOLA" : estado.vidas + " BOLAS");
    } else if (ev.tipo === "fase") {
      mostradorFase = 2.2;
      ctl.aviso("FASE LIMPA · +" + ev.bonus);
      [784, 988, 1175, 1568].forEach((f, i) => F.som.bip(f, 0.12, "triangle", 0.035, i * 0.09));
    }
  }

  function explodir(x, y, cor, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = F.aleatorio(50, 190);
      faiscas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: F.aleatorio(0.25, 0.6), cor });
    }
    if (faiscas.length > 220) faiscas = faiscas.slice(-220);
  }

  /* ponteiro: o mouse move a raquete passando por cima; o dedo, arrastando */
  let tocando = false, inicioToque = null;
  canvas.addEventListener("pointerdown", e => {
    tocando = true; inicioToque = { x: e.clientX, y: e.clientY, t: Date.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch (erro) { /* ok */ }
    entrada.alvoX = F.pontoNoCanvas(canvas, e, N.L, N.A).x;
    if (e.pointerType === "mouse" && ctl.fase === "jogando") N.lancar(estado);
  });
  canvas.addEventListener("pointermove", e => {
    if (e.pointerType === "mouse" || tocando) entrada.alvoX = F.pontoNoCanvas(canvas, e, N.L, N.A).x;
  });
  const soltar = e => {
    if (tocando && inicioToque && e.pointerType !== "mouse") {
      const curto = Date.now() - inicioToque.t < 300 && Math.hypot(e.clientX - inicioToque.x, e.clientY - inicioToque.y) < 14;
      if (ctl.fase === "jogando" && (curto || estado.bolas.some(b => b.presa))) N.lancar(estado);
    }
    tocando = false; inicioToque = null;
  };
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", () => { tocando = false; });

  function desenhar(dt) {
    ctx.save();
    if (tremor > 0) { tremor -= dt; ctx.translate(F.aleatorio(-3, 3) * tremor * 4, F.aleatorio(-3, 3) * tremor * 4); }
    const fundo = ctx.createLinearGradient(0, 0, 0, N.A);
    fundo.addColorStop(0, "#0d1d42"); fundo.addColorStop(1, "#140a2e");
    ctx.fillStyle = fundo; ctx.fillRect(-10, -10, N.L + 20, N.A + 20);
    ctx.strokeStyle = "rgba(63,224,255,.06)"; ctx.lineWidth = 1;
    for (let x = 0; x <= N.L; x += 30) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, N.A); ctx.stroke(); }
    for (let y = 0; y <= N.A; y += 30) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(N.L, y + 0.5); ctx.stroke(); }

    /* tijolos */
    for (const t of estado.tijolos) {
      if (t.vida === Infinity) {
        ctx.fillStyle = "#56607a"; ctx.fillRect(t.x + 1, t.y + 1, t.w - 2, t.h - 2);
        ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(t.x + 3, t.y + 3, t.w - 6, 3);
        continue;
      }
      const cor = CORES[t.vida] || "#fff";
      ctx.shadowColor = cor; ctx.shadowBlur = 8; ctx.fillStyle = cor;
      ctx.fillRect(t.x + 1.5, t.y + 1.5, t.w - 3, t.h - 3);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(t.x + 3, t.y + 3, t.w - 6, 3);
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(t.x + 3, t.y + t.h - 5, t.w - 6, 2);
      if (t.premio) { ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui"; ctx.textAlign = "center"; ctx.fillText("★", t.x + t.w / 2, t.y + t.h - 4); }
    }

    /* poderes */
    for (const p of estado.poderes) {
      const info = N.PODERES[p.tipo];
      ctx.shadowColor = info.cor; ctx.shadowBlur = 12; ctx.fillStyle = info.cor;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(p.x - 15, p.y - 8, 30, 16, 8) : ctx.rect(p.x - 15, p.y - 8, 30, 16); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = "#061024"; ctx.font = "bold 12px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(info.letra, p.x, p.y + 1); ctx.textBaseline = "alphabetic";
    }

    /* raquete */
    const r = estado.raquete;
    const grad = ctx.createLinearGradient(r.x - r.w / 2, 0, r.x + r.w / 2, 0);
    grad.addColorStop(0, "#ff5c8a"); grad.addColorStop(0.5, estado.efeitos.larga > 0 ? "#45f59a" : "#3fe0ff"); grad.addColorStop(1, "#b06bff");
    ctx.shadowColor = "#3fe0ff"; ctx.shadowBlur = 14; ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(r.x - r.w / 2, N.RAQUETE_Y, r.w, N.RAQUETE_A, 6) : ctx.rect(r.x - r.w / 2, N.RAQUETE_Y, r.w, N.RAQUETE_A); ctx.fill();
    ctx.shadowBlur = 0;

    /* bolas */
    for (const b of estado.bolas) {
      ctx.shadowColor = "#fff"; ctx.shadowBlur = 14; ctx.fillStyle = estado.efeitos.lenta > 0 ? "#d7b8ff" : "#ffffff";
      ctx.beginPath(); ctx.arc(b.x, b.y, N.RAIO, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
    if (estado.bolas.some(b => b.presa) && ctl.fase === "jogando") {
      ctx.fillStyle = "rgba(220,240,255," + (0.55 + Math.sin(relogio * 5) * 0.3) + ")";
      ctx.font = "bold 13px system-ui"; ctx.textAlign = "center";
      ctx.fillText("TOQUE OU ESPAÇO PARA LANÇAR", N.L / 2, N.RAQUETE_Y - 40);
    }

    /* vidas e fase */
    ctx.textAlign = "left"; ctx.font = "bold 12px system-ui"; ctx.fillStyle = "#ff8fb0";
    ctx.fillText("♥".repeat(Math.max(0, estado.vidas)), 10, 24);
    ctx.textAlign = "right"; ctx.fillStyle = "#9fdcff";
    ctx.fillText("FASE " + (estado.fase + 1) + " · " + N.FASES[estado.fase % N.FASES.length].nome.toUpperCase(), N.L - 10, 24);
    if (mostradorFase > 0 && ctl.fase === "jogando") {
      mostradorFase -= dt;
      ctx.globalAlpha = Math.min(1, mostradorFase);
      ctx.textAlign = "center"; ctx.font = "900 26px system-ui"; ctx.fillStyle = "#fff"; ctx.shadowColor = "#3fe0ff"; ctx.shadowBlur = 16;
      ctx.fillText(N.FASES[estado.fase % N.FASES.length].nome.toUpperCase(), N.L / 2, 330);
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    faiscas.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; p.vida -= dt; });
    faiscas = faiscas.filter(p => p.vida > 0);
    faiscas.forEach(p => { ctx.globalAlpha = Math.min(1, p.vida * 2.2); ctx.fillStyle = p.cor; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); });
    ctx.globalAlpha = 1;
    ctx.restore();
  }
})();
