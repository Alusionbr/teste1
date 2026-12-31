"use strict";
/* Entrada do Fliperama: lista as máquinas e mostra o recorde de cada uma. */
(function () {
  const F = window.Fliperama;

  /* Recorde do Neo Blocks, que guarda um valor por modo com chaves próprias. */
  function recordeNeoBlocks() {
    let melhor = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf("neo_blocks_best_") === 0) melhor = Math.max(melhor, Number(localStorage.getItem(k)) || 0);
      }
    } catch (e) { /* sem armazenamento */ }
    return melhor;
  }

  const MAQUINAS = [
    {
      id: "neo-blocks", nome: "Neo Blocks", genero: "Blocos que caem",
      texto: "Encaixe as peças e feche linhas. Oito modos, de Zen a Sobrevivência.",
      cor: "#3fe0ff", recorde: recordeNeoBlocks,
      arte: '<rect x="14" y="10" width="12" height="12"/><rect x="26" y="10" width="12" height="12"/><rect x="26" y="22" width="12" height="12"/><rect x="38" y="22" width="12" height="12" class="b"/><rect x="14" y="46" width="12" height="12" class="c"/><rect x="26" y="46" width="12" height="12" class="c"/><rect x="38" y="46" width="12" height="12" class="b"/><rect x="50" y="46" width="12" height="12" class="b"/>'
    },
    {
      id: "encaixe", nome: "Encaixe 8×8", genero: "Quebra-cabeça de peças",
      texto: "Arraste três peças por rodada e limpe linhas e colunas. Sem pressa, ou contra o relógio.",
      cor: "#45f59a", recorde: () => F.melhorDoJogo("encaixe"),
      arte: '<rect x="10" y="10" width="11" height="11"/><rect x="22" y="10" width="11" height="11"/><rect x="34" y="10" width="11" height="11" class="b"/><rect x="10" y="22" width="11" height="11" class="c"/><rect x="46" y="22" width="11" height="11" class="b"/><rect x="10" y="34" width="11" height="11" class="c"/><rect x="22" y="34" width="11" height="11" class="c"/><rect x="46" y="46" width="11" height="11"/><rect x="34" y="46" width="11" height="11"/>'
    },
    {
      id: "cristais", nome: "Chuva de Cristais", genero: "Combine três",
      texto: "Gire a coluna que cai e alinhe três cristais iguais. Cadeias valem muito mais.",
      cor: "#ff5c8a", recorde: () => F.melhorDoJogo("cristais"),
      arte: '<polygon points="34,6 44,16 34,26 24,16"/><circle cx="34" cy="36" r="9" class="b"/><polygon points="34,47 44,64 24,64" class="c"/><polygon points="12,52 20,44 28,52 20,60" class="b"/><polygon points="48,52 56,44 64,52 56,60" class="b"/>'
    },
    {
      id: "serpente", nome: "Serpente Neon", genero: "Cobrinha",
      texto: "Coma as frutas, cresça e não morda a própria cauda. Com bordas, sem bordas ou no labirinto.",
      cor: "#b06bff", recorde: () => F.melhorDoJogo("serpente"),
      arte: '<path d="M10 50 H30 V26 H54" fill="none" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" class="traco"/><circle cx="56" cy="26" r="7"/><circle cx="56" cy="52" r="5" class="c"/>'
    },
    {
      id: "ricochete", nome: "Ricochete", genero: "Quebra-tijolos",
      texto: "Rebata a bola e quebre os tijolos de cinco fases, com poderes que caem do alto.",
      cor: "#ffab45", recorde: () => F.melhorDoJogo("ricochete"),
      arte: '<rect x="8" y="10" width="16" height="7"/><rect x="26" y="10" width="16" height="7" class="b"/><rect x="44" y="10" width="16" height="7"/><rect x="8" y="19" width="16" height="7" class="b"/><rect x="44" y="19" width="16" height="7" class="b"/><circle cx="36" cy="40" r="5" class="c"/><rect x="22" y="56" width="26" height="6" rx="3"/>'
    }
  ];

  const lista = document.getElementById("maquinas");
  function montar() {
    lista.textContent = "";
    let total = 0;
    MAQUINAS.forEach(m => {
      const recorde = m.recorde();
      total += recorde;
      const a = document.createElement("a");
      a.className = "maquina";
      a.href = "./" + m.id + "/";
      a.style.setProperty("--cor", m.cor);
      a.innerHTML =
        '<svg class="arte" viewBox="0 0 68 68" aria-hidden="true">' + m.arte + "</svg>" +
        '<div class="info"><small></small><h2></h2><p></p></div>' +
        '<div class="placa"><span>Recorde</span><strong></strong><b>Jogar ▶</b></div>';
      a.querySelector("small").textContent = m.genero;
      a.querySelector("h2").textContent = m.nome;
      a.querySelector("p").textContent = m.texto;
      a.querySelector(".placa strong").textContent = recorde ? recorde.toLocaleString("pt-BR") : "—";
      lista.appendChild(a);
    });
    document.getElementById("totalRecordes").textContent = total
      ? "Soma dos seus recordes: " + total.toLocaleString("pt-BR") + " pontos"
      : "Nenhum recorde ainda. Que tal começar pelo Neo Blocks?";
  }

  document.getElementById("btnZerar").addEventListener("click", () => {
    if (!window.confirm("Apagar os recordes de todos os jogos neste aparelho? Isso não tem volta.")) return;
    try {
      const apagar = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.indexOf("fliperama:recorde:") === 0 || k.indexOf("neo_blocks_best_") === 0)) apagar.push(k);
      }
      apagar.forEach(k => localStorage.removeItem(k));
    } catch (e) { /* sem armazenamento */ }
    montar();
  });

  F.ligarBotaoSom(document.getElementById("btnSom"));
  /* voltar para esta página pelo botão do navegador mostra os recordes novos */
  window.addEventListener("pageshow", montar);
  montar();
})();
