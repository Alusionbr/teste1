import test from "node:test";
import assert from "node:assert/strict";
import {
  aparenciaPadrao, comCor, corEscolhida, contraste, corLegivel, coresDoDestaque, estiloInfo, estilos, lerAparencia, normalizarAparencia,
  normalizarCor, normalizarEstilo, proximoEstilo, salvarAparencia, temaEfetivo, textoSobre,
} from "./estilos.ts";

const memoria = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

test("o estilo padrão no primeiro acesso é o Calmo", () => {
  assert.deepEqual(aparenciaPadrao(), { estilo: "calmo", cores: {} });
  assert.deepEqual(lerAparencia(memoria(), "u1"), { estilo: "calmo", cores: {} });
  assert.deepEqual(lerAparencia(undefined), { estilo: "calmo", cores: {} });
});

test("valores inválidos voltam ao padrão e a cor precisa ser #rrggbb", () => {
  assert.equal(normalizarEstilo("neon"), "calmo");
  assert.equal(normalizarEstilo("original"), "original");
  assert.equal(normalizarCor("azul"), null);
  assert.equal(normalizarCor("#ABCDEF"), "#abcdef");
  assert.deepEqual(normalizarAparencia({ estilo: "feira", cores: { feira: "javascript:alert(1)" } }), { estilo: "feira", cores: {} });
  assert.deepEqual(normalizarAparencia(null), aparenciaPadrao());
});

test("a escolha fica por usuário e o último valor serve de ponto de partida", () => {
  const d = memoria();
  salvarAparencia(d, "ana", { estilo: "caderno", cores: { caderno: "#1f3f73" } });
  assert.deepEqual(lerAparencia(d, "ana"), { estilo: "caderno", cores: { caderno: "#1f3f73" } });
  assert.deepEqual(lerAparencia(d, "outra-pessoa"), { estilo: "caderno", cores: { caderno: "#1f3f73" } });
  salvarAparencia(d, "jose", { estilo: "noturno", cores: {} });
  assert.equal(lerAparencia(d, "ana").estilo, "caderno");
  assert.equal(lerAparencia(d, "jose").estilo, "noturno");
});

test("armazenamento quebrado não derruba o app", () => {
  const ruim = { getItem: () => "{não é json", setItem: () => { throw new Error("cheio"); } };
  assert.deepEqual(lerAparencia(ruim, "u"), aparenciaPadrao());
  assert.doesNotThrow(() => salvarAparencia(ruim, "u", aparenciaPadrao()));
});

test("trocar com um toque passa por todos os estilos e volta ao primeiro", () => {
  let e = estilos[0] as string;
  const vistos = [e];
  for (let i = 0; i < estilos.length; i++) { e = proximoEstilo(e as never); vistos.push(e); }
  assert.deepEqual(vistos, ["calmo", "caderno", "feira", "noturno", "calmo"]);
  assert.equal(proximoEstilo("original"), "calmo");
});

test("a cor de destaque de cada estilo é legível como botão e como texto", () => {
  for (const id of estilos) {
    const c = coresDoDestaque(id, null);
    assert.ok(contraste(c.destaque, c.sobre) >= 4.5, `${id}: texto sobre o destaque`);
    assert.ok(contraste(c.texto, estiloInfo[id].papel) >= 4.5, `${id}: destaque como texto`);
  }
});

test("qualquer cor escolhida vira uma cor legível", () => {
  for (const cor of ["#ffff00", "#00ff88", "#ff69b4", "#fafafa", "#000000", "#7fdbff"]) {
    for (const id of estilos) {
      const c = coresDoDestaque(id, cor);
      assert.ok(contraste(c.destaque, c.sobre) >= 4.5, `${cor} em ${id}: botão`);
      assert.ok(contraste(c.texto, estiloInfo[id].papel) >= 4.5, `${cor} em ${id}: texto de destaque`);
    }
  }
  assert.equal(textoSobre("#ffff00"), "#14110c");
  assert.equal(textoSobre("#4338ca"), "#ffffff");
  assert.equal(corLegivel("#4338ca", "#ffffff"), "#4338ca");
});

test("o tema dos estilos novos é definido pelo próprio estilo", () => {
  assert.equal(temaEfetivo({ estilo: "calmo", cores: {} }, "dark"), "light");
  assert.equal(temaEfetivo({ estilo: "noturno", cores: {} }, "light"), "dark");
  assert.equal(temaEfetivo({ estilo: "original", cores: {} }, "system"), "system");
});

test("cada estilo lembra a própria cor e voltar ao estilo restaura a escolha", () => {
  let ap = aparenciaPadrao();
  ap = comCor(ap, "#6A43D6");
  assert.equal(corEscolhida(ap), "#6a43d6");
  ap = { ...ap, estilo: "feira" };
  assert.equal(corEscolhida(ap), null);
  ap = comCor(ap, "#2447d6");
  ap = { ...ap, estilo: "calmo" };
  assert.equal(corEscolhida(ap), "#6a43d6");
  ap = comCor(ap, null);
  assert.equal(corEscolhida(ap), null);
  assert.equal(corEscolhida({ ...ap, estilo: "feira" }), "#2447d6");
  assert.deepEqual(comCor({ estilo: "original", cores: {} }, "#ffffff"), { estilo: "original", cores: {} });
});
