"use strict";
/* Chuva de Cristais — tela, controles e efeitos. As regras ficam em nucleo.js. */
(function () {
  const F = window.Fliperama, N = window.CristaisNucleo;
  const CASA = 36, BX = 10, BY = 10, W = 306, H = 488;
  const LADO_X = BX + N.COLUNAS * CASA + 14;
  const CORES = ["#3fe0ff", "#ff5c8a", "#ffd84a", "#45f59a", "#b06bff", "#ff8a3d"];
  const canvas = document.getElementById("tela");
  const ctx = F.telaNitida(canvas, W, H);

  let estado = N.criar({ modo: "classico" });
  let acumulado = 0, limpando = false, espera = 0, segurandoBaixo = false;
  let faiscas = [], brilho = [], relogio = 0;

  const ctl = F.partida({
    id: "cristais",
    nome: "Chuva de Cristais",
    modos: N.MODOS,
    modo: "classico",
    instrucao: "Gire a coluna para trocar a ordem das cores. Três iguais em linha, em pé ou na diagonal quebram.",
    teclas: {
      ArrowLeft: "esquerda", ArrowRight: "direita", ArrowUp: "girar", ArrowDown: "baixo", Space: "soltar",
      KeyA: "esquerda", KeyD: "direita", KeyW: "girar", KeyX: "girar", KeyS: "baixo"
    },
    repetir: ["esquerda", "direita"],
    preparar(modo) {
      estado = N.criar({ modo });
      acumulado = 0; limpando = false; espera = 0; segurandoBaixo = false; faiscas = []; brilho = [];
    },
    passo(dt) {
      if (limpando) {
        espera -= dt;
        if (espera > 0) return;
        const r = N.resolverPasso(estado);
        if (!r) { limpando = false; sincronizar(); return; }
        espera = 0.3;
        r.removidas.forEach(c => {
          brilho.push({ x: c.x, y: c.y, tipo: c.tipo, vida: 0.3 });
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * Math.PI * 2, v = F.aleatorio(40, 170);
            faiscas.push({ x: BX + (c.x + 0.5) * CASA, y: BY + (c.y + 0.5) * CASA, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: F.aleatorio(0.3, 0.7), cor: cor(c.tipo) });
          }
        });
        const notas = [523, 659, 784, 1046, 1318, 1568];
        F.som.bip(notas[Math.min(notas.length - 1, r.cadeia - 1)], 0.12, "triangle", 0.04);
        if (r.coringa) ctl.aviso("CORINGA! +" + r.ganho);
        else if (r.cadeia > 1) ctl.aviso("CADEIA ×" + r.cadeia + " · +" + r.ganho);
        if (r.subiuNivel) { ctl.aviso("NÍVEL " + N.nivel(estado)); F.som.bip(1046, 0.2, "sine", 0.045, 0.1, 1.2); }
        sincronizar();
        return;
      }
      if (!estado.peca) return;
      acumulado += dt * 1000;
      const ms = segurandoBaixo ? Math.min(45, N.intervalo(estado)) : N.intervalo(estado);
      if (acumulado < ms) return;
      acumulado = 0;
      const r = N.descer(estado);
      if (r === "desceu" && segurandoBaixo) { estado.pontos += 1; sincronizar(); }
      if (r === "travou") aposTravar();
    },
    agir(acao, fase) {
      if (acao === "baixo") { segurandoBaixo = fase !== "fim"; return; }
      if (fase === "fim" || limpando || !estado.peca) return;
      if (acao === "esquerda" || acao === "direita") { if (N.mover(estado, acao === "esquerda" ? -1 : 1)) F.som.bip(320, 0.025, "triangle", 0.012); }
      else if (acao === "girar") { N.girar(estado); F.som.bip(560, 0.04, "triangle", 0.02); }
      else if (acao === "soltar" && fase === "inicio") { N.soltar(estado); F.som.bip(190, 0.09, "triangle", 0.04); aposTravar(); }
    },
    desenhar(dt) { relogio += dt; desenhar(dt); }
  });

  function aposTravar() {
    sincronizar();
    acumulado = 0;
    if (estado.acabou) { ctl.terminar("Fim de jogo", "Os cristais chegaram ao topo.", false); return; }
    F.som.bip(150, 0.06, "triangle", 0.025);
    limpando = true; espera = 0.08;
  }
  function sincronizar() {
    if (ctl.pontos !== estado.pontos) { ctl.pontos = estado.pontos; }
    ctl.nivel = N.nivel(estado);
    ctl.atualizarPlacar();
  }

  F.deslizar(canvas, dir => {
    if (ctl.fase !== "jogando" || limpando || !estado.peca) return;
    if (dir === "esquerda" || dir === "direita") N.mover(estado, dir === "esquerda" ? -1 : 1);
    else if (dir === "cima" || dir === "toque") { N.girar(estado); F.som.bip(560, 0.04, "triangle", 0.02); }
    else if (dir === "baixo") { N.soltar(estado); F.som.bip(190, 0.09, "triangle", 0.04); aposTravar(); }
  });

  function cor(tipo) { return tipo === N.CORINGA ? "hsl(" + ((relogio * 160) % 360) + ",100%,70%)" : CORES[tipo]; }

  /* Cada cor tem também um formato próprio, para quem não distingue bem as cores. */
  function cristal(x, y, tipo, alfa) {
    const cx = x + CASA / 2, cy = y + CASA / 2, r = CASA * 0.4;
    const c = cor(tipo);
    ctx.save();
    ctx.globalAlpha = alfa === undefined ? 1 : alfa;
    ctx.fillStyle = "rgba(255,255,255,.04)"; ctx.fillRect(x + 1, y + 1, CASA - 2, CASA - 2);
    ctx.shadowColor = c; ctx.shadowBlur = 12; ctx.fillStyle = c;
    ctx.beginPath();
    const poligono = (lados, giro, raio) => { for (let i = 0; i < lados; i++) { const a = giro + i * Math.PI * 2 / lados; ctx.lineTo(cx + Math.cos(a) * raio, cy + Math.sin(a) * raio); } ctx.closePath(); };
    if (tipo === 0 || tipo === N.CORINGA) poligono(4, -Math.PI / 2, r);
    else if (tipo === 1) ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
    else if (tipo === 2) poligono(3, -Math.PI / 2, r * 1.05);
    else if (tipo === 3) ctx.rect(cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5);
    else if (tipo === 4) poligono(6, 0, r * 0.95);
    else { for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r; const a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.beginPath(); ctx.arc(cx - r * 0.28, cy - r * 0.3, r * 0.18, 0, Math.PI * 2); ctx.fill();
    if (tipo === N.CORINGA) { ctx.fillStyle = "#061024"; ctx.font = "bold 13px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("✦", cx, cy + 1); ctx.textBaseline = "alphabetic"; }
    ctx.restore();
  }

  function desenhar(dt) {
    const fundo = ctx.createLinearGradient(0, 0, 0, H);
    fundo.addColorStop(0, "#0c1c3f"); fundo.addColorStop(1, "#1a0c33");
    ctx.fillStyle = fundo; ctx.fillRect(0, 0, W, H);

    /* poço */
    ctx.fillStyle = "rgba(4,10,28,.75)"; ctx.fillRect(BX - 3, BY - 3, N.COLUNAS * CASA + 6, N.LINHAS * CASA + 6);
    ctx.strokeStyle = "rgba(63,224,255,.08)"; ctx.lineWidth = 1;
    for (let x = 1; x < N.COLUNAS; x++) { ctx.beginPath(); ctx.moveTo(BX + x * CASA + 0.5, BY); ctx.lineTo(BX + x * CASA + 0.5, BY + N.LINHAS * CASA); ctx.stroke(); }
    ctx.strokeStyle = "rgba(255,92,138,.35)"; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(BX, BY + 0.5); ctx.lineTo(BX + N.COLUNAS * CASA, BY + 0.5); ctx.stroke(); ctx.setLineDash([]);

    for (let y = 0; y < N.LINHAS; y++) for (let x = 0; x < N.COLUNAS; x++) {
      const g = estado.grade[y][x];
      if (g !== null) cristal(BX + x * CASA, BY + y * CASA, g);
    }
    /* sombra de onde a coluna vai cair */
    if (estado.peca && ctl.fase !== "menu") {
      const p = estado.peca, sy = N.sombra(estado);
      if (sy !== p.y) p.gemas.forEach((g, i) => { if (sy + i >= 0) cristal(BX + p.x * CASA, BY + (sy + i) * CASA, g, 0.18); });
      p.gemas.forEach((g, i) => { if (p.y + i >= 0) cristal(BX + p.x * CASA, BY + (p.y + i) * CASA, g); });
    }
    brilho.forEach(b => { b.vida -= dt; });
    brilho = brilho.filter(b => b.vida > 0);
    brilho.forEach(b => {
      ctx.globalAlpha = b.vida / 0.3; ctx.fillStyle = "#fff"; ctx.shadowColor = cor(b.tipo); ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.arc(BX + (b.x + 0.5) * CASA, BY + (b.y + 0.5) * CASA, CASA * 0.45 * (1.3 - b.vida), 0, Math.PI * 2); ctx.fill();
    });
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;

    /* lateral: próxima peça e nível */
    ctx.fillStyle = "#8fb0dc"; ctx.font = "900 10px system-ui"; ctx.textAlign = "center";
    const meio = LADO_X + (W - LADO_X) / 2;
    ctx.fillText("PRÓXIMA", meio, 26);
    ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.fillRect(LADO_X, 34, W - LADO_X - 6, CASA * 3 + 14);
    estado.proxima.forEach((g, i) => cristal(meio - CASA / 2, 41 + i * CASA, g));
    ctx.fillStyle = "#8fb0dc"; ctx.fillText("NÍVEL", meio, 190);
    ctx.fillStyle = "#fff"; ctx.font = "900 22px system-ui"; ctx.fillText(String(N.nivel(estado)), meio, 216);
    ctx.fillStyle = "#8fb0dc"; ctx.font = "900 10px system-ui"; ctx.fillText("CRISTAIS", meio, 250);
    ctx.fillStyle = "#fff"; ctx.font = "900 18px system-ui"; ctx.fillText(String(estado.quebrados), meio, 272);
    const prox = 30 - (estado.quebrados % 30);
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(LADO_X + 4, 282, W - LADO_X - 14, 5);
    ctx.fillStyle = "#45f59a"; ctx.fillRect(LADO_X + 4, 282, (W - LADO_X - 14) * (1 - prox / 30), 5);

    faiscas.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; p.vida -= dt; });
    faiscas = faiscas.filter(p => p.vida > 0);
    faiscas.forEach(p => { ctx.globalAlpha = Math.min(1, p.vida * 2); ctx.fillStyle = p.cor; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); });
    ctx.globalAlpha = 1;
  }
})();
