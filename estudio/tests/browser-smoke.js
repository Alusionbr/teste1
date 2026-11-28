"use strict";
/*
 * Teste de ponta a ponta no Chromium (Playwright), sem rede externa.
 * Abre o app, gera uma batida de cada estilo, toca, renderiza a exportação
 * e confere que o áudio não sai mudo nem estourado; passa por todas as abas
 * no desktop e no celular; testa desfazer, piano roll e importação de MIDI.
 *
 * Uso:
 *   python3 -m http.server 8766 -d estudio      (em outro terminal)
 *   node estudio/tests/browser-smoke.js [pasta-para-screenshots]
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const BASE = process.env.ESTUDIO_URL || "http://127.0.0.1:8766/";
const SAIDA = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "estudio-"));

(async () => {
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const erros = [];
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1, permissions: ["microphone"] });
  const page = await ctx.newPage();
  page.on("pageerror", e => erros.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error") erros.push("console: " + m.text()); });
  await page.goto(BASE);
  await page.waitForFunction(() => typeof APP !== "undefined" && APP.proj && SONS.catalogo.pacotes.length > 0);
  await page.click("body");

  // Estado inicial: projeto vazio, sem dados de exemplo.
  const inicial = await page.evaluate(() => ({ faixas: APP.proj.faixas.length, arranjo: APP.proj.arranjo.length }));
  assert.deepEqual(inicial, { faixas: 0, arranjo: 0 }, "projeto novo começa vazio");
  await page.screenshot({ path: path.join(SAIDA, "01-vazio.png") });

  // Multiamostras carregam, escolhem a nota mais próxima e renderizam offline.
  const amostras = await page.evaluate(async () => {
    await ENGINE.acordar();
    const resultados = [];
    for (const id of ["reais/piano", "reais/violino"]) {
      await SONS.prepararSom(id);
      const info = SONS.info(id);
      const f = MODEL.criarFaixa("sampler", { som: id, raiz: info.raiz });
      const baixa = SONS.amostraPara(f, 48), alta = SONS.amostraPara(f, 79);
      const antiga = SONS.amostraPara({ tipo: "sampler", som: "instrumentos/piano-c4", raiz: 60 }, 72);
      resultados.push({ baixa, alta, antiga, carregou: !!SONS.bufferPronto(baixa.id) && !!SONS.bufferPronto(alta.id) });
      editar("teste de instrumento", p => {
        p.faixas = [f]; p.padroes = [MODEL.criarPadrao("P", 16)]; p.padraoAtual = p.padroes[0].id; p.arranjo = [];
        p.padroes[0].notas[f.id] = [{ i: 0, d: 4, n: 60, v: 0.8 }, { i: 8, d: 4, n: 76, v: 0.8 }];
      }, { tudo: true });
      const b = await ENGINE.renderizar({ modo: "padrao", repeticoes: 1, cauda: 0.5 });
      resultados[resultados.length - 1].audivel = b.getChannelData(0).some(x => Math.abs(x) > 0.001);
    }
    return resultados;
  });
  for (const r of amostras) {
    assert.notEqual(r.baixa.id, r.alta.id);
    assert.equal(r.antiga.id, "instrumentos/piano-c4");
    assert.ok(r.carregou && r.audivel);
  }

  // A cauda do reverb aparece na exportação e difere entre os canais.
  const reverb = await page.evaluate(async () => {
    editar("teste de reverb", p => {
      const f = MODEL.criarFaixa("bateria", { som: "trap/snare", mix: { reverb: 1 } });
      p.faixas = [f]; p.padroes = [MODEL.criarPadrao("P", 16)]; p.padraoAtual = p.padroes[0].id; p.arranjo = [];
      p.padroes[0].celulas[f.id] = [{ i: 0, v: 1, r: 1, p: 1 }];
    }, { tudo: true });
    const b = await ENGINE.renderizar({ modo: "padrao", repeticoes: 1, cauda: 1 });
    const l = b.getChannelData(0), r = b.getChannelData(1);
    let energia = 0, diferenca = 0;
    for (let i = Math.floor(b.sampleRate * 0.6); i < Math.min(l.length, b.sampleRate * 1.5); i++) {
      energia += l[i] * l[i] + r[i] * r[i]; diferenca += Math.abs(l[i] - r[i]);
    }
    return { energia, diferenca, finito: !l.some(x => !Number.isFinite(x)) && !r.some(x => !Number.isFinite(x)) };
  });
  assert.ok(reverb.energia > 0.001 && reverb.diferenca > 0.01 && reverb.finito, "reverb estéreo com cauda finita");

  // Cada efeito altera a exportação sem gerar valores inválidos.
  const efeitos = await page.evaluate(async () => {
    editar("teste de efeitos", p => {
      const f = MODEL.criarFaixa("sampler", { som: "instrumentos/piano-c4", raiz: 60 });
      p.faixas = [f]; p.padroes = [MODEL.criarPadrao("P", 16)]; p.padraoAtual = p.padroes[0].id; p.arranjo = [];
      p.padroes[0].notas[f.id] = [{ i: 0, d: 4, n: 60, v: 0.8 }];
    }, { tudo: true });
    const render = async () => {
      const b = await ENGINE.renderizar({ modo: "padrao", repeticoes: 1, cauda: 1 });
      return [Array.from(b.getChannelData(0)), Array.from(b.getChannelData(1))];
    };
    const seco = await render(), resultados = {};
    for (const nome of ["chorus", "bitcrusher", "pingpong"]) {
      editar("efeito", p => { p.faixas[0].mix[nome] = 1; }, { leve: true });
      const molhado = await render();
      let diferenca = 0, estereo = 0, finito = true;
      for (let i = 0; i < seco[0].length; i++) {
        diferenca += Math.abs(molhado[0][i] - seco[0][i]);
        estereo += Math.abs(molhado[0][i] - molhado[1][i]);
        if (!Number.isFinite(molhado[0][i]) || !Number.isFinite(molhado[1][i])) finito = false;
      }
      resultados[nome] = { diferenca, estereo, finito };
      editar("efeito", p => { p.faixas[0].mix[nome] = 0; }, { leve: true });
    }
    return resultados;
  });
  for (const [nome, r] of Object.entries(efeitos)) assert.ok(r.finito && r.diferenca > 1, nome + " altera o áudio");
  assert.ok(efeitos.pingpong.estereo > 1, "ping-pong alterna os canais");

  // Seleção múltipla e cópia pela interface, com desfazer.
  await page.evaluate(() => {
    editar("preparar notas", p => {
      const f = MODEL.criarFaixa("synth", { preset: "Pluck" });
      p.faixas = [f]; p.padroes = [MODEL.criarPadrao("P", 16)]; p.padraoAtual = p.padroes[0].id;
      p.padroes[0].notas[f.id] = [{ i: 0, d: 1, n: 60, v: 0.8 }, { i: 2, d: 1, n: 64, v: 0.7 }];
      APP.faixaSel = f.id;
    });
    mostrarVisao("teclado");
  });
  const teclado = page.locator("#v-teclado");
  await teclado.getByRole("button", { name: "Selecionar todas", exact: true }).click();
  await teclado.getByRole("button", { name: "Copiar notas", exact: true }).click();
  await teclado.getByRole("button", { name: "Colar notas", exact: true }).click();
  let notasCopiadas = await page.evaluate(() => MODEL.padraoAtual(APP.proj).notas[APP.proj.faixas[0].id]);
  assert.deepEqual(notasCopiadas.map(n => n.i), [0, 2, 3, 5]);
  await page.evaluate(() => desfazer());
  notasCopiadas = await page.evaluate(() => MODEL.padraoAtual(APP.proj).notas[APP.proj.faixas[0].id]);
  assert.equal(notasCopiadas.length, 2, "desfazer remove as notas coladas");
  await page.evaluate(() => mostrarVisao("batida"));

  // Gerador: cada estilo cria faixas, notas e renderiza áudio audível sem estourar.
  const estilos = await page.evaluate(() => Object.keys(GENERATE.ESTILOS));
  for (const id of estilos) {
    const r = await page.evaluate(async id => {
      editar("teste", p => { p.faixas = []; p.padroes = [MODEL.criarPadrao("P", 16)]; p.padraoAtual = p.padroes[0].id; p.arranjo = []; }, { tudo: true });
      editar("gerar", p => GENERATE.aplicarEstilo(p, id, { semente: 42, partes: { melodia: true }, presetDe: INSTR.presetDe }), { tudo: true });
      const buf = await ENGINE.renderizar({ modo: "padrao", repeticoes: 1, cauda: 0.5 });
      const d = buf.getChannelData(0); let pico = 0, soma = 0;
      for (let i = 0; i < d.length; i++) { pico = Math.max(pico, Math.abs(d[i])); soma += d[i] * d[i]; }
      return { faixas: APP.proj.faixas.length, pico, rms: Math.sqrt(soma / d.length), dur: buf.duration, nan: d.some(Number.isNaN) };
    }, id);
    assert.ok(r.faixas >= 4, `${id}: criou faixas (${r.faixas})`);
    assert.ok(!r.nan, `${id}: sem NaN`);
    assert.ok(r.rms > 0.02, `${id}: áudio audível (rms ${r.rms.toFixed(3)})`);
    assert.ok(r.pico <= 1.0001, `${id}: limitador segura o pico (${r.pico.toFixed(3)})`);
    console.log(`ok estilo ${id}: ${r.faixas} faixas, ${r.dur.toFixed(2)} s, rms ${r.rms.toFixed(3)}, pico ${r.pico.toFixed(3)}`);
  }
  await page.evaluate(() => pedirRender());
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SAIDA, "02-batida.png") });

  // Tocar ao vivo: o relógio anda e parar funciona.
  await page.click("#btTocar");
  await page.waitForTimeout(1200);
  const tocando = await page.evaluate(() => ({ t: ENGINE.tocando, pos: ENGINE.posicao() }));
  assert.ok(tocando.t, "está tocando");
  assert.ok(tocando.pos && tocando.pos.passo > 0, "posição andou");
  await page.screenshot({ path: path.join(SAIDA, "03-tocando.png") });
  await page.click("#btTocar");
  assert.equal(await page.evaluate(() => ENGINE.tocando), false, "parou");

  // Passo da grade: clicar liga, desfazer desliga.
  await page.evaluate(() => { APP.modoPasso = "ligar"; pedirRender(); });
  await page.waitForTimeout(100);
  const sel = '.passo[data-i="1"]';
  const antes = await page.$eval(sel, b => b.classList.contains("on"));
  await page.click(sel);
  assert.notEqual(await page.$eval(sel, b => b.classList.contains("on")), antes, "passo alternou");
  await page.click("#btDesfazer");
  await page.waitForTimeout(100);
  assert.equal(await page.$eval(sel, b => b.classList.contains("on")), antes, "desfazer voltou o passo");

  // Todas as abas abrem sem erro.
  for (const v of ["teclado", "arranjo", "mixer", "sons", "projeto", "batida"]) {
    await page.click(`#abas button[data-visao="${v}"]`);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SAIDA, `04-${v}.png`) });
  }

  // Piano roll: clicar no vazio cria nota.
  await page.click('#abas button[data-visao="teclado"]');
  await page.waitForTimeout(200);
  const n0 = await page.evaluate(() => { const f = APP.proj.faixas.find(x => x.tipo === "synth" || x.tipo === "sampler"); APP.faixaSel = f.id; pedirRender(); return (MODEL.padraoAtual(APP.proj).notas[f.id] || []).length; });
  await page.waitForTimeout(150);
  const box = await page.$eval(".roll-area", el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await page.mouse.click(box.x + 30 * 13 + 10, box.y + 40);
  const n1 = await page.evaluate(() => (MODEL.padraoAtual(APP.proj).notas[APP.faixaSel] || []).length);
  assert.ok(n1 > n0, `piano roll criou nota (${n0} → ${n1})`);

  // Arranjo + exportação da música.
  const musica = await page.evaluate(async () => {
    editar("arr", p => { for (let k = 0; k < 2; k++) p.arranjo.push({ id: MODEL.uid("b"), padraoId: p.padraoAtual, inicio: k, pista: 0 }); p.modo = "musica"; }, { tudo: true });
    const b = await ENGINE.renderizar({ modo: "musica" });
    return { dur: b.duration, len: MODEL.duracaoMusica(APP.proj) };
  });
  assert.ok(musica.dur > 2, "música renderizada");

  // MIDI: exporta e reimporta mantendo as notas.
  const midi = await page.evaluate(() => {
    const p = APP.proj, evs = MODEL.eventosDoPadrao(p, MODEL.padraoAtual(p), 0, 64);
    const bytes = FORMATS.midiEncode({ bpm: p.bpm, pistas: [{ nome: "x", canal: 0, notas: evs.filter(e => p.faixas.find(f => f.id === e.faixaId).tipo !== "bateria").map(e => ({ ...e })) }] });
    const volta = FORMATS.midiDecode(bytes);
    return { ida: evs.filter(e => p.faixas.find(f => f.id === e.faixaId).tipo !== "bateria").length, volta: volta.pistas[0].notas.length, bpm: volta.bpm };
  });
  assert.equal(midi.volta, midi.ida, "MIDI ida e volta");

  // Gravação pelo microfone (dispositivo falso do Chromium): vira clipe no arranjo.
  const clipesAntes = await page.evaluate(() => APP.proj.clipes.length);
  await page.evaluate(() => { PREFS.contagem = false; });
  await page.click("#btGravar");
  await page.waitForTimeout(1500);
  assert.ok(await page.evaluate(() => ENGINE.gravando), "gravando");
  await page.click("#btGravar");
  await page.waitForFunction(n => APP.proj.clipes.length > n, clipesAntes, { timeout: 10000 });
  const clipe = await page.evaluate(() => { const c = APP.proj.clipes[APP.proj.clipes.length - 1]; return { dur: c.duracao, som: c.som, faixa: MODEL.acharFaixa(APP.proj, c.faixaId).tipo }; });
  assert.equal(clipe.faixa, "audio");
  assert.ok(clipe.dur > 0.5, "gravação tem duração (" + clipe.dur + ")");
  await page.click('#abas button[data-visao="arranjo"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SAIDA, "05-arranjo-gravado.png") });

  // Importar um WAV pela aba Sons e editar a onda.
  const wavTeste = path.join(SAIDA, "teste.wav");
  await page.evaluate(() => {}); // garante página viva
  const bytes = await page.evaluate(() => { const n = 22050, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = Math.sin(i / 8) * (i % 5000 < 900 ? 0.8 : 0.02); return [...FORMATS.wavEncode([c], 44100, 16)]; });
  fs.writeFileSync(wavTeste, Buffer.from(bytes));
  await page.click('#abas button[data-visao="sons"]');
  const meusAntes = await page.evaluate(() => SONS.usuario.length);
  await page.setInputFiles('#v-sons input[type="file"]', wavTeste);
  await page.waitForFunction(n => SONS.usuario.length > n, meusAntes);
  await page.click('#listaMeus .som:first-child button:has-text("Editar")');
  await page.waitForSelector("dialog[open] canvas.onda");
  await page.click('dialog[open] button:has-text("Normalizar")');
  await page.screenshot({ path: path.join(SAIDA, "06-editor.png") });
  await page.click('dialog[open] button:has-text("Salvar como novo")');
  await page.waitForFunction(n => SONS.usuario.length > n + 1, meusAntes);

  // Projeto completo (.zip): exporta e importa de volta como cópia, com os sons.
  await page.click('#abas button[data-visao="projeto"]');
  await page.waitForSelector('#v-projeto button:has-text("Projeto completo")');
  const [down] = await Promise.all([page.waitForEvent("download"), page.click('#v-projeto button:has-text("Projeto completo")')]);
  const zip = path.join(SAIDA, "projeto.pulso.zip");
  await down.saveAs(zip);
  const nomeAntes = await page.evaluate(() => APP.proj.nome);
  await page.setInputFiles('#v-projeto input[type="file"]', zip);
  await page.click('dialog[open] button:has-text("Abrir como cópia")');
  await page.waitForFunction(n => APP.proj.nome === n + " (importado)", nomeAntes);
  const imp = await page.evaluate(async () => { const faltando = await SONS.prepararProjeto(APP.proj); return { clipes: APP.proj.clipes.length, faltando: faltando.length }; });
  assert.ok(imp.clipes >= 1 && imp.faltando === 0, "projeto importado com o áudio gravado");

  // Celular: abas embaixo, grade cabe na largura, gaveta do inspetor abre.
  const cel = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pc = await cel.newPage();
  pc.on("pageerror", e => erros.push("celular pageerror: " + e.message));
  await pc.goto(BASE);
  await pc.waitForFunction(() => typeof APP !== "undefined" && APP.proj && SONS.catalogo.pacotes.length > 0);
  await pc.evaluate(() => { editar("g", p => GENERATE.aplicarEstilo(p, "funk", { semente: 7, presetDe: INSTR.presetDe }), { tudo: true }); });
  await pc.waitForTimeout(300);
  const larg = await pc.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: innerWidth }));
  assert.ok(larg.doc <= larg.win + 1, `celular sem rolagem lateral na página (${larg.doc} > ${larg.win})`);
  await pc.screenshot({ path: path.join(SAIDA, "10-celular-batida.png") });
  await pc.tap(".faixa-cab .nome");
  await pc.waitForTimeout(400);
  assert.ok(await pc.$eval("#inspetor", el => el.classList.contains("aberto")), "gaveta do inspetor abriu");
  await pc.screenshot({ path: path.join(SAIDA, "11-celular-inspetor.png") });
  await pc.tap(".fechar-insp");
  for (const v of ["teclado", "arranjo", "mixer", "sons", "projeto"]) {
    await pc.tap(`#abas button[data-visao="${v}"]`);
    await pc.waitForTimeout(250);
    await pc.screenshot({ path: path.join(SAIDA, `12-celular-${v}.png`) });
  }

  assert.deepEqual(erros, [], "sem erros no console:\n" + erros.join("\n"));
  await browser.close();
  console.log("Tudo certo. Screenshots em", SAIDA);
})().catch(e => { console.error(e); process.exit(1); });
