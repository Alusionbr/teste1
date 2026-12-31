"use strict";
/* Encaixe 8×8 — tela, arrastar e soltar, teclado. As regras ficam em nucleo.js. */
(function () {
  const F = window.Fliperama, N = window.EncaixeNucleo;
  const W = 360, H = 520, CASA = 40, BX = 20, BY = 20, LADO = N.LADO;
  const BANDEJA_Y = 352, BANDEJA_A = 156, MINI = 22;
  const CORES = ["#3fe0ff", "#b06bff", "#ff8a3d", "#45f59a", "#ff5c8a", "#ffd84a", "#4f8bff"];
  const canvas = document.getElementById("tela");
  const ctx = F.telaNitida(canvas, W, H);

  let estado = N.criar({ modo: "classico" });
  let arrasto = null, selecionada = 0, cursor = { x: 2, y: 2 }, usandoTeclado = false;
  let efeitos = [], faiscas = [], relogio = 0, tremor = 0;

  const ctl = F.partida({
    id: "encaixe",
    nome: "Encaixe 8×8",
    modos: N.MODOS,
    modo: "classico",
    nivelInicial: 0,
    instrucao: "Arraste as peças para o tabuleiro. Complete linhas ou colunas para limpar espaço.",
    teclas: {
      ArrowLeft: "esquerda", ArrowRight: "direita", ArrowUp: "cima", ArrowDown: "baixo",
      Digit1: "p1", Digit2: "p2", Digit3: "p3", Numpad1: "p1", Numpad2: "p2", Numpad3: "p3",
      Space: "colocar", Enter: "colocar", NumpadEnter: "colocar"
    },
    repetir: ["esquerda", "direita", "cima", "baixo"],
    preparar(modo) {
      estado = N.criar({ modo });
      arrasto = null; selecionada = 0; efeitos = []; faiscas = []; tremor = 0; usandoTeclado = false;
    },
    passo(dt) {
      if (N.correrTempo(estado, dt)) ctl.terminar("Tempo esgotado", "O relógio zerou com " + estado.linhas + " linhas limpas.", true);
    },
    agir(acao, fase) {
      if (fase === "fim") return;
      usandoTeclado = true;
      if (acao === "p1" || acao === "p2" || acao === "p3") { escolher(Number(acao[1]) - 1); return; }
      if (acao === "proxima") { for (let i = 1; i <= 3; i++) { const v = (selecionada + i) % 3; if (estado.oferta[v]) { escolher(v); break; } } return; }
      const p = estado.oferta[selecionada];
      if (!p) { escolherPrimeira(); return; }
      if (acao === "esquerda") cursor.x--; else if (acao === "direita") cursor.x++;
      else if (acao === "cima") cursor.y--; else if (acao === "baixo") cursor.y++;
      else if (acao === "colocar") { tentar(selecionada, cursor.x, cursor.y); return; }
      prenderCursor();
    },
    desenhar(dt) { relogio += dt; desenhar(dt); }
  });

  function escolher(v) { if (estado.oferta[v]) { selecionada = v; prenderCursor(); F.som.bip(420, 0.03, "triangle", 0.015); } }
  function escolherPrimeira() { const v = estado.oferta.findIndex(Boolean); if (v >= 0) { selecionada = v; prenderCursor(); } }
  function prenderCursor() {
    const p = estado.oferta[selecionada];
    if (!p) return;
    cursor.x = Math.max(0, Math.min(LADO - p.largura, cursor.x));
    cursor.y = Math.max(0, Math.min(LADO - p.altura, cursor.y));
  }

  function tentar(vaga, x, y) {
    const r = N.colocar(estado, vaga, x, y);
    if (!r.ok) { F.som.bip(150, 0.08, "sawtooth", 0.02); tremor = 0.15; return false; }
    ctl.somar(r.pontos);
    ctl.definirNivel(estado.linhas);
    F.som.bip(300, 0.05, "triangle", 0.03);
    if (r.limpas.length) {
      const n = r.linhas.length + r.colunas.length;
      r.limpas.forEach(c => {
        efeitos.push({ x: c.x, y: c.y, cor: CORES[c.cor] || "#fff", vida: 0.45 });
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2, v = F.aleatorio(40, 160);
          faiscas.push({ x: BX + (c.x + 0.5) * CASA, y: BY + (c.y + 0.5) * CASA, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: F.aleatorio(0.3, 0.6), cor: CORES[c.cor] || "#fff" });
        }
      });
      [660, 880, 1046, 1318].slice(0, Math.min(4, n + 1)).forEach((f, i) => F.som.bip(f, 0.1, "triangle", 0.035, i * 0.06));
      if (r.limpou_tudo) ctl.aviso("TABULEIRO LIMPO! +300");
      else if (r.sequencia > 1) ctl.aviso("SEQUÊNCIA ×" + r.sequencia + " · +" + r.pontos);
      else if (n > 1) ctl.aviso(n + " DE UMA VEZ · +" + r.pontos);
    }
    if (!estado.oferta[selecionada]) escolherPrimeira();
    if (r.acabou) ctl.terminar("Sem espaço", "Nenhuma das peças cabe mais no tabuleiro.", false);
    return true;
  }

  /* ---------- ponteiro ---------- */
  function vagaEm(p) {
    if (p.y < BANDEJA_Y || p.y > BANDEJA_Y + BANDEJA_A) return -1;
    return Math.max(0, Math.min(2, Math.floor(p.x / (W / 3))));
  }
  function cantoDoArrasto(a) {
    const peca = estado.oferta[a.vaga];
    const elevar = a.toque ? CASA * 1.7 : 0;
    const left = a.x - peca.largura * CASA / 2, top = a.y - peca.altura * CASA / 2 - elevar;
    return { left, top, gx: Math.round((left - BX) / CASA), gy: Math.round((top - BY) / CASA) };
  }

  canvas.addEventListener("pointerdown", e => {
    if (ctl.fase !== "jogando") return;
    usandoTeclado = false;
    const p = F.pontoNoCanvas(canvas, e, W, H);
    const v = vagaEm(p);
    if (v >= 0 && estado.oferta[v]) {
      selecionada = v;
      arrasto = { vaga: v, x: p.x, y: p.y, inicio: { x: p.x, y: p.y, t: Date.now() }, toque: e.pointerType !== "mouse", moveu: false };
      try { canvas.setPointerCapture(e.pointerId); } catch (erro) { /* ok */ }
      F.som.bip(420, 0.03, "triangle", 0.015);
      return;
    }
    /* toque no tabuleiro com uma peça escolhida: centraliza a peça na casa tocada */
    const gx = Math.floor((p.x - BX) / CASA), gy = Math.floor((p.y - BY) / CASA);
    const peca = estado.oferta[selecionada];
    if (peca && gx >= 0 && gy >= 0 && gx < LADO && gy < LADO) tentar(selecionada, gx - Math.floor((peca.largura - 1) / 2), gy - Math.floor((peca.altura - 1) / 2));
  });
  canvas.addEventListener("pointermove", e => {
    if (!arrasto) return;
    const p = F.pontoNoCanvas(canvas, e, W, H);
    arrasto.x = p.x; arrasto.y = p.y;
    if (Math.hypot(p.x - arrasto.inicio.x, p.y - arrasto.inicio.y) > 8) arrasto.moveu = true;
  });
  canvas.addEventListener("pointerup", () => {
    if (!arrasto) return;
    const a = arrasto; arrasto = null;
    if (!a.moveu || !estado.oferta[a.vaga]) return;
    const c = cantoDoArrasto(a);
    if (ctl.fase === "jogando") tentar(a.vaga, c.gx, c.gy);
  });
  canvas.addEventListener("pointercancel", () => { arrasto = null; });

  /* ---------- desenho ---------- */
  function desenhar(dt) {
    ctx.save();
    if (tremor > 0) { tremor -= dt; ctx.translate(F.aleatorio(-3, 3) * tremor * 6, 0); }
    const fundo = ctx.createLinearGradient(0, 0, W, H);
    fundo.addColorStop(0, "#0b1f40"); fundo.addColorStop(1, "#170d34");
    ctx.fillStyle = fundo; ctx.fillRect(-10, -10, W + 20, H + 20);

    if (estado.modo === "relogio") {
      const frac = estado.tempo / 120;
      ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(BX, 6, LADO * CASA, 6);
      ctx.fillStyle = estado.tempo < 15 ? "#ff5c8a" : "#45f59a"; ctx.fillRect(BX, 6, Math.min(1, frac) * LADO * CASA, 6);
    }

    /* tabuleiro */
    ctx.fillStyle = "rgba(6,14,35,.8)"; ctx.fillRect(BX - 4, BY - 4, LADO * CASA + 8, LADO * CASA + 8);
    for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
      ctx.fillStyle = (x + y) % 2 ? "rgba(70,120,210,.10)" : "rgba(70,120,210,.05)";
      ctx.fillRect(BX + x * CASA + 1, BY + y * CASA + 1, CASA - 2, CASA - 2);
    }

    /* o que vai ser posicionado (arrasto ou cursor do teclado) */
    let fantasma = null;
    if (arrasto && arrasto.moveu && estado.oferta[arrasto.vaga]) {
      const c = cantoDoArrasto(arrasto);
      fantasma = { peca: estado.oferta[arrasto.vaga], gx: c.gx, gy: c.gy };
    } else if (usandoTeclado && ctl.fase === "jogando" && estado.oferta[selecionada]) {
      fantasma = { peca: estado.oferta[selecionada], gx: cursor.x, gy: cursor.y };
    }
    let destaque = { linhas: [], colunas: [] }, valido = false;
    if (fantasma) { valido = N.cabe(estado, fantasma.peca, fantasma.gx, fantasma.gy); destaque = N.previsao(estado, fantasma.peca, fantasma.gx, fantasma.gy); }

    for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
      const v = estado.grade[y][x];
      if (v === null) continue;
      const vai = destaque.linhas.includes(y) || destaque.colunas.includes(x);
      F.bloco(ctx, BX + x * CASA, BY + y * CASA, CASA, vai ? "#ffffff" : CORES[v]);
    }
    if (fantasma) {
      for (const [cx, cy] of fantasma.peca.casas) {
        const gx = fantasma.gx + cx, gy = fantasma.gy + cy;
        if (gx < 0 || gy < 0 || gx >= LADO || gy >= LADO) continue;
        ctx.fillStyle = valido ? "rgba(255,255,255,.22)" : "rgba(255,92,138,.25)";
        ctx.fillRect(BX + gx * CASA + 2, BY + gy * CASA + 2, CASA - 4, CASA - 4);
      }
      if (valido) {
        ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 2;
        destaque.linhas.forEach(gy => ctx.strokeRect(BX + 1, BY + gy * CASA + 1, LADO * CASA - 2, CASA - 2));
        destaque.colunas.forEach(gx => ctx.strokeRect(BX + gx * CASA + 1, BY + 1, CASA - 2, LADO * CASA - 2));
      }
    }

    /* efeitos de limpeza */
    efeitos.forEach(f => { f.vida -= dt; });
    efeitos = efeitos.filter(f => f.vida > 0);
    efeitos.forEach(f => {
      const s = 1 + (0.45 - f.vida) * 1.5;
      ctx.globalAlpha = f.vida / 0.45;
      ctx.fillStyle = f.cor; ctx.shadowColor = f.cor; ctx.shadowBlur = 16;
      const cx = BX + (f.x + 0.5) * CASA, cy = BY + (f.y + 0.5) * CASA, m = CASA * 0.42 * s;
      ctx.fillRect(cx - m, cy - m, m * 2, m * 2);
    });
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;

    /* bandeja com as três peças */
    ctx.fillStyle = "rgba(255,255,255,.04)"; ctx.fillRect(8, BANDEJA_Y, W - 16, BANDEJA_A);
    for (let v = 0; v < 3; v++) {
      const peca = estado.oferta[v];
      const cx = (W / 3) * (v + 0.5), cy = BANDEJA_Y + BANDEJA_A / 2;
      if (ctl.fase === "jogando" && v === selecionada && peca) {
        ctx.strokeStyle = "rgba(63,224,255,.55)"; ctx.lineWidth = 2;
        ctx.strokeRect((W / 3) * v + 12, BANDEJA_Y + 6, W / 3 - 24, BANDEJA_A - 12);
      }
      if (!peca || (arrasto && arrasto.moveu && arrasto.vaga === v)) continue;
      const cabe = N.cabeEmAlgumLugar(estado, peca);
      const ox = cx - peca.largura * MINI / 2, oy = cy - peca.altura * MINI / 2;
      for (const [x, y] of peca.casas) F.bloco(ctx, ox + x * MINI, oy + y * MINI, MINI, CORES[peca.cor], cabe ? 1 : 0.3);
    }

    /* peça sendo arrastada, em tamanho real */
    if (arrasto && arrasto.moveu && estado.oferta[arrasto.vaga]) {
      const peca = estado.oferta[arrasto.vaga], c = cantoDoArrasto(arrasto);
      for (const [x, y] of peca.casas) F.bloco(ctx, c.left + x * CASA, c.top + y * CASA, CASA, CORES[peca.cor], 0.92);
    }

    faiscas.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 180 * dt; p.vida -= dt; });
    faiscas = faiscas.filter(p => p.vida > 0);
    faiscas.forEach(p => { ctx.globalAlpha = Math.min(1, p.vida * 2); ctx.fillStyle = p.cor; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); });
    ctx.globalAlpha = 1;

    if (estado.modo === "relogio") {
      ctx.fillStyle = estado.tempo < 15 ? "#ff8fb0" : "#bfe9ff"; ctx.font = "bold 12px system-ui"; ctx.textAlign = "right";
      ctx.fillText(Math.ceil(estado.tempo) + " s", W - 10, BANDEJA_Y + BANDEJA_A - 8);
    }
    ctx.restore();
  }
})();
