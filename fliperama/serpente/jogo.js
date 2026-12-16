"use strict";
/* Serpente Neon — tela, controles e efeitos. As regras ficam em nucleo.js. */
(function () {
  const F = window.Fliperama, N = window.SerpenteNucleo;
  const CASAS = 20, CASA = 20, LADO = CASAS * CASA;
  const canvas = document.getElementById("tela");
  const ctx = F.telaNitida(canvas, LADO, LADO);

  let estado = N.criar({ modo: "classico" });
  let anterior = estado.cobra.map(p => ({ ...p }));
  let acumulado = 0, relogio = 0, faiscas = [], tremor = 0;

  const modos = {};
  Object.keys(N.MODOS).forEach(k => { modos[k] = { nome: N.MODOS[k].nome, descricao: N.MODOS[k].descricao }; });

  const ctl = F.partida({
    id: "serpente",
    nome: "Serpente Neon",
    modos,
    modo: "classico",
    instrucao: "Deslize o dedo no campo ou use as setas. Coma as frutas e não bata em nada.",
    teclas: {
      ArrowUp: "cima", ArrowDown: "baixo", ArrowLeft: "esquerda", ArrowRight: "direita",
      KeyW: "cima", KeyS: "baixo", KeyA: "esquerda", KeyD: "direita"
    },
    iniciaCom: ["cima", "baixo", "esquerda", "direita"],
    preparar(modo) {
      estado = N.criar({ modo, largura: CASAS, altura: CASAS });
      anterior = estado.cobra.map(p => ({ ...p }));
      acumulado = 0; faiscas = []; tremor = 0;
    },
    passo(dt) {
      acumulado += dt * 1000;
      const ms = N.intervalo(estado);
      if (acumulado < ms) return;
      acumulado -= ms;
      anterior = estado.cobra.map(p => ({ ...p }));
      const nivelAntes = N.nivel(estado);
      const r = N.avancar(estado);
      if (r.pontos) ctl.somar(r.pontos);
      if (r.comeu) {
        F.som.bip(660 + Math.min(600, estado.comidas * 12), 0.07, "square", 0.025);
        explodir(estado.cobra[0], "#ff4fd8", 14);
        if (N.nivel(estado) > nivelAntes) { ctl.definirNivel(N.nivel(estado)); ctl.aviso("NÍVEL " + N.nivel(estado)); F.som.bip(1046, 0.18, "triangle", 0.04, 0.06); }
        if (estado.bonus) ctl.aviso("ESTRELA DOURADA!");
      }
      if (r.bonus) { ctl.aviso("BÔNUS +" + r.pontos); explodir(estado.cobra[0], "#ffd84a", 26); F.som.bip(988, 0.1, "triangle", 0.04); F.som.bip(1480, 0.14, "triangle", 0.04, 0.08); }
      if (r.venceu) { ctl.terminar("Campo dominado!", "A serpente ocupou tudo.", true); return; }
      if (r.morreu) {
        tremor = 0.35;
        explodir(estado.cobra[0], "#ff5c8a", 30);
        if (navigator.vibrate) navigator.vibrate(120);
        ctl.terminar("Fim de jogo", "A serpente bateu.", false);
      }
    },
    agir(acao, fase) {
      if (fase !== "inicio") return;
      if (N.virar(estado, acao)) F.som.bip(300, 0.025, "triangle", 0.012);
    },
    desenhar(dt) { relogio += dt; desenhar(dt); }
  });

  F.deslizar(canvas, dir => {
    if (dir === "toque") return;
    if (ctl.fase === "menu" || ctl.fase === "fim") ctl.comecar();
    if (ctl.fase === "jogando") N.virar(estado, dir);
  });

  function explodir(p, cor, n) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, v = F.aleatorio(40, 160);
      faiscas.push({ x: (p.x + 0.5) * CASA, y: (p.y + 0.5) * CASA, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vida: F.aleatorio(0.3, 0.7), cor });
    }
  }

  function posicaoSuave(i, f) {
    const atual = estado.cobra[i], antes = anterior[i];
    if (!antes || ctl.fase !== "jogando") return { x: atual.x, y: atual.y };
    if (Math.abs(atual.x - antes.x) > 1 || Math.abs(atual.y - antes.y) > 1) return { x: atual.x, y: atual.y };
    return { x: antes.x + (atual.x - antes.x) * f, y: antes.y + (atual.y - antes.y) * f };
  }

  function desenhar(dt) {
    const f = ctl.fase === "jogando" ? Math.min(1, acumulado / N.intervalo(estado)) : 1;
    ctx.save();
    if (tremor > 0) { tremor -= dt; ctx.translate(F.aleatorio(-4, 4) * tremor * 3, F.aleatorio(-4, 4) * tremor * 3); }

    /* fundo quadriculado */
    const fundo = ctx.createLinearGradient(0, 0, LADO, LADO);
    fundo.addColorStop(0, "#0a1f3d"); fundo.addColorStop(1, "#160f35");
    ctx.fillStyle = fundo; ctx.fillRect(-10, -10, LADO + 20, LADO + 20);
    for (let y = 0; y < CASAS; y++) for (let x = 0; x < CASAS; x++) {
      if ((x + y) % 2) { ctx.fillStyle = "rgba(80,140,220,.06)"; ctx.fillRect(x * CASA, y * CASA, CASA, CASA); }
    }
    if (estado.bordas) { ctx.strokeStyle = "rgba(255,92,138,.55)"; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, LADO - 3, LADO - 3); }

    /* paredes do labirinto */
    estado.obstaculos.forEach(k => {
      const [x, y] = k.split(",").map(Number);
      F.bloco(ctx, x * CASA, y * CASA, CASA, "#7c4dff");
    });

    /* fruta */
    if (estado.comida) {
      const c = estado.comida, pulso = 1 + Math.sin(relogio * 7) * 0.12;
      ctx.save();
      ctx.translate((c.x + 0.5) * CASA, (c.y + 0.5) * CASA); ctx.scale(pulso, pulso);
      ctx.shadowColor = "#ff4fd8"; ctx.shadowBlur = 16; ctx.fillStyle = "#ff4fd8";
      ctx.beginPath(); ctx.arc(0, 1, CASA * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = "#45f59a";
      ctx.beginPath(); ctx.ellipse(3, -6, 4, 2, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.arc(-3, -2, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    /* estrela dourada com anel de tempo */
    if (estado.bonus) {
      const b = estado.bonus, cx = (b.x + 0.5) * CASA, cy = (b.y + 0.5) * CASA;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(relogio * 2);
      ctx.shadowColor = "#ffd84a"; ctx.shadowBlur = 18; ctx.fillStyle = "#ffd84a";
      estrela(ctx, 0, 0, CASA * 0.48, CASA * 0.2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "rgba(255,216,74,.7)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, CASA * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (b.passos / 45)); ctx.stroke();
    }

    /* serpente: corpo em faixa contínua, do rabo para a cabeça */
    const pts = estado.cobra.map((_, i) => posicaoSuave(i, f));
    for (let i = pts.length - 1; i > 0; i--) {
      const a = pts[i], b = pts[i - 1];
      if (Math.abs(a.x - b.x) > 1.5 || Math.abs(a.y - b.y) > 1.5) continue;
      const t = i / pts.length;
      ctx.strokeStyle = "hsl(" + (175 + t * 90) + ",95%," + (60 - t * 12) + "%)";
      ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10;
      ctx.lineWidth = CASA * (0.78 - t * 0.28); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo((a.x + 0.5) * CASA, (a.y + 0.5) * CASA); ctx.lineTo((b.x + 0.5) * CASA, (b.y + 0.5) * CASA); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    const h = pts[0], d = N.DIRECOES[estado.direcao];
    const hx = (h.x + 0.5) * CASA, hy = (h.y + 0.5) * CASA;
    ctx.fillStyle = estado.viva ? "#3fe0ff" : "#ff5c8a"; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(hx, hy, CASA * 0.46, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    const px = -d.y, py = d.x;
    [-1, 1].forEach(lado => {
      const ox = hx + d.x * 4 + px * lado * 4.5, oy = hy + d.y * 4 + py * lado * 4.5;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ox, oy, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#061024"; ctx.beginPath(); ctx.arc(ox + d.x * 1.2, oy + d.y * 1.2, 1.5, 0, Math.PI * 2); ctx.fill();
    });

    /* faíscas */
    faiscas.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.vida -= dt; });
    faiscas = faiscas.filter(p => p.vida > 0);
    faiscas.forEach(p => { ctx.globalAlpha = Math.min(1, p.vida * 2); ctx.fillStyle = p.cor; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function estrela(c, x, y, r1, r2) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + i * Math.PI / 5;
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }
})();
