"use strict";
/*
 * theory.js — teoria musical PURA (sem DOM, sem áudio). Roda no Node para teste.
 * Notas são números MIDI (60 = Dó central). Escalas e acordes em semitons.
 */
(function (root) {
  const NOMES = ["Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"];
  const CIFRA = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  const ESCALAS = {
    maior: { nome: "Maior", passos: [0, 2, 4, 5, 7, 9, 11] },
    menor: { nome: "Menor natural", passos: [0, 2, 3, 5, 7, 8, 10] },
    menorHarm: { nome: "Menor harmônica", passos: [0, 2, 3, 5, 7, 8, 11] },
    dorico: { nome: "Dórico", passos: [0, 2, 3, 5, 7, 9, 10] },
    frigio: { nome: "Frígio", passos: [0, 1, 3, 5, 7, 8, 10] },
    mixolidio: { nome: "Mixolídio", passos: [0, 2, 4, 5, 7, 9, 10] },
    pentaMenor: { nome: "Pentatônica menor", passos: [0, 3, 5, 7, 10] },
    pentaMaior: { nome: "Pentatônica maior", passos: [0, 2, 4, 7, 9] },
    blues: { nome: "Blues", passos: [0, 3, 5, 6, 7, 10] },
    cromatica: { nome: "Cromática (livre)", passos: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  };

  // Progressões em graus (0 = primeiro grau da escala), por clima.
  const PROGRESSOES = {
    menor: [[0, 5, 2, 6], [0, 3, 4, 0], [0, 5, 3, 4], [0, 6, 5, 6], [0, 3, 0, 4], [5, 6, 0, 0]],
    maior: [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [1, 4, 0, 0], [0, 3, 0, 4], [3, 4, 2, 5]],
  };

  const freq = m => 440 * Math.pow(2, (m - 69) / 12);
  const nomeNota = (m, cifra) => (cifra ? CIFRA : NOMES)[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  const ehPreta = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);

  function escala(nome) { return (ESCALAS[nome] || ESCALAS.menor).passos; }
  function naEscala(m, tonica, nomeEscala) {
    const rel = (((m - tonica) % 12) + 12) % 12;
    return escala(nomeEscala).includes(rel);
  }
  // Leva uma nota para a nota mais próxima da escala (empate: para baixo).
  function prenderNaEscala(m, tonica, nomeEscala) {
    for (let d = 0; d < 12; d++) {
      if (naEscala(m - d, tonica, nomeEscala)) return m - d;
      if (naEscala(m + d, tonica, nomeEscala)) return m + d;
    }
    return m;
  }
  // Nota do grau g (pode passar de 7: sobe oitava) a partir da tônica na oitava base.
  function grau(g, tonica, nomeEscala, base = 60) {
    const p = escala(nomeEscala), n = p.length;
    const oit = Math.floor(g / n), i = ((g % n) + n) % n;
    return base + (((tonica % 12) + 12) % 12) + p[i] + 12 * oit;
  }
  // Tríade (ou tétrade) diatônica empilhando terças a partir do grau.
  function acordeDoGrau(g, tonica, nomeEscala, base = 60, notas = 3) {
    const r = [];
    for (let k = 0; k < notas; k++) r.push(grau(g + 2 * k, tonica, nomeEscala, base));
    return r;
  }
  function qualidade(acorde) {
    const t = acorde[1] - acorde[0], q = acorde[2] - acorde[0];
    if (t === 4 && q === 7) return "";
    if (t === 3 && q === 7) return "m";
    if (t === 3 && q === 6) return "dim";
    if (t === 4 && q === 8) return "aum";
    return "";
  }
  function nomeAcorde(acorde) { return CIFRA[((acorde[0] % 12) + 12) % 12] + qualidade(acorde); }

  const THEORY = { NOMES, CIFRA, ESCALAS, PROGRESSOES, freq, nomeNota, ehPreta, escala, naEscala, prenderNaEscala, grau, acordeDoGrau, nomeAcorde };
  if (typeof module !== "undefined" && module.exports) module.exports = THEORY; else root.THEORY = THEORY;
})(typeof window !== "undefined" ? window : globalThis);
