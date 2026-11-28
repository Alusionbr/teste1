# Pulso Estúdio — guia de continuidade

Documento para quem for continuar o desenvolvimento (pessoa ou assistente de código). Leia inteiro antes de mexer. Uso do app: `README.md`. Teste manual: `checklist-manual.md`.

## Estado atual (versão 1.4.0)

Funciona e está testado: sequenciador, piano roll, synth subtrativo com 18 timbres, sampler com glide (808 deslizando), pads, gerador em 10 estilos, arranjo com pistas de padrões e de áudio, gravação de voz alinhada à batida, mixer com EQ/filtro/saturação/eco/reverb/chorus/bitcrusher/delay ping-pong/sidechain, editor de onda com fatiamento, biblioteca de 65 sons sintetizados e piano e violino acústicos CC0 com multiamostra, exportação WAV/stems/MIDI/projeto .zip, importação de MIDI/áudio/projeto, Web MIDI, PWA offline.

## Arquitetura

Scripts clássicos (sem módulos) carregados em ordem pelo `index.html`; cada arquivo declara um objeto global. Arquivo novo entra no `index.html` **e** no `SHELL` do `sw.js` (o teste de contrato confere).

```txt
theory.js       PURO  notas, escalas, acordes, progressões
model.js        PURO  formato do projeto, normalização, eventos (swing/repique), edição de padrão
generate.js     PURO  estilos, batidas por texto ("x.o3?"), baixo/acordes/melodia com semente
fileformats.js  PURO  WAV, MIDI (SMF tipo 1) e ZIP "stored"
core.js         APP_VERSION, h(), toast, IndexedDB (DB), PREFS, APP, editar()/desfazer/refazer, salvar
instruments.js  vozes Web Audio: tocarAmostra (bateria/sampler/glide/grupo de corte), tocarSynth, PRESETS
sounds.js       biblioteca: catálogo do app + sons do usuário no IndexedDB, cache de AudioBuffer
engine.js       grafo do mixer, agendador com lookahead, sidechain, metrônomo, render offline, gravação
ui-base.js      diálogos empilháveis, deslizante/seletor/chips, pedirRender, novaFaixa
ui-*.js         uma tela por arquivo (batida, teclado, arranjo, mixer, sons, editor, projeto, inspetor)
midi.js         Web MIDI (entrada)
ui.js           topo/transporte, abas, gravação, atalhos, laço de animação, início
sw.js/offline.js  cache do casco + cache separado dos WAV
```

Os arquivos PUROS rodam no Node (`node --test`): mantenha-os sem DOM e sem Web Audio.

## Princípios (não quebrar)

1. **Versão única.** `APP_VERSION` (core.js), `VERSION` (sw.js), `data-version` e todos os `?v=` do index.html andam juntos. Mudou qualquer arquivo, suba os três. Mudou os sons? Suba também `SONS_VERSAO` no sw.js.
2. **Toda mudança do projeto passa por `editar(rótulo, fn, opções)`.** Isso grava o passo de desfazer, salva com atraso e avisa as telas. `chave` junta ajustes contínuos (arrastar) num passo só; `leve:true` não redesenha (só ressincroniza o áudio) — usado em deslizantes e em edição de passo, onde redesenhar mataria o gesto.
3. **Depois de desfazer, `APP.proj` é outro objeto.** Nunca guarde referência a faixa/padrão entre eventos: procure de novo por id (`MODEL.acharFaixa(p, id)`) dentro do `editar`.
4. **Projeto novo vem vazio.** Sem faixas ou músicas de exemplo. Kits e estilos são ferramentas que o usuário aciona.
5. **Mesmo código toca ao vivo e exporta.** `instruments.js` e o grafo recebem o contexto por parâmetro. Não use o `AudioContext` global dentro de uma voz, senão a exportação (OfflineAudioContext) quebra.
6. **O relógio é o do AudioContext.** O `setInterval` só acorda o agendador; o instante de cada som vem de `ctx.currentTime`. Não agende som com `setTimeout`.
7. **Parar corta tudo pelo ganho de sessão** (`ch.sessao` em engine.js): cada vez que toca, as vozes entram por um GainNode novo por faixa; parar fecha esse ganho. Não volte a "silenciar a entrada por 80 ms": notas agendadas além disso voltavam a soar.
8. **Exportação nunca estoura.** `limitarArquivo()` (engine.js) é um limitador com antecipação de 5 ms e teto −0,3 dBFS aplicado ao buffer renderizado; ao vivo há o compressor-limitador e uma curva de teto suave. O teste de navegador confere pico ≤ 1 em todos os estilos.
9. **Importar nunca substitui sem perguntar** (diálogo com Abrir como cópia / Substituir). `normalizarProjeto` descarta o que não presta sem lançar erro — continue lendo arquivos de versões antigas ao mudar o formato.
10. **Nada de recurso externo** (CDN, fonte remota, biblioteca). O teste de contrato procura isso. Web MIDI, MediaRecorder, CompressionStream e Web Share são APIs nativas.
11. **Biblioteca de sons é obra própria.** Só entra som gerado pelo `tools/make-estudio-sounds.js` ou com licença CC0 conferida e registrada em `sons/LICENCA.md`. Não baixar pacotes de terceiros com licença duvidosa (é publicado no GitHub Pages).
12. **Sons do usuário ficam no aparelho.** Gravações nunca vão para servidor; viajam só no .zip do projeto, quando o usuário exporta.

Os efeitos por faixa em `engine.js` usam chorus modulado, quantização de amplitude e delay ping-pong sincronizado ao BPM; os controles começam em zero em projetos antigos. O reverb em `engine.js` calcula uma resposta ao impulso estéreo a partir da rede de filtros Freeverb de Jezar (domínio público); o mesmo impulso alimenta o grafo ao vivo e o render offline.

Amostras acústicas: `sons/sons.json` lista `amostras` com id, arquivo e raiz; `SONS.prepararSom` carrega o conjunto antes de tocar ou renderizar e `SONS.amostraPara` escolhe a nota mais próxima. O script de síntese preserva e cataloga os WAV CC0 já convertidos; fontes e licença estão em `sons/LICENCA.md`. Projetos antigos e sons do usuário continuam usando uma amostra.

## Modelo de dados (resumo — detalhes em `model.js`)

```js
projeto = { formato:"pulso-estudio", versao:1, id, nome, bpm, swing, tonica, escala,
  faixas:[{ id, nome, tipo:"bateria"|"synth"|"sampler"|"audio", cor, papel, som, raiz, preset, synth,
            ajustes:{afinacao, ataque, liberacao, inicio, fim, reverso, corte, glide},
            mix:{volume, pan, mudo, solo, eco, reverb, drive, chorus, bitcrusher, pingpong, filtro:{tipo,freq,q}, eq:{grave,medio,agudo}, duck, fonteDuck} }],
  padroes:[{ id, nome, passos:16|32|48|64,
             celulas:{ [faixaId]: [{i, v, r, p}] },   // bateria: passo, força, repique, chance
             notas:{ [faixaId]: [{i, d, n, v}] } }],  // synth/sampler: início, duração (passos), nota MIDI, força
  padraoAtual, arranjo:[{id, padraoId, inicio (compasso), pista}],
  clipes:[{id, faixaId, som, inicio (passos), corte (s), duracao (s), ganho}],
  master:{volume, limitador, cola}, modo:"padrao"|"musica" }
```

Unidade de tempo: **passo = semicolcheia** (16 por compasso 4/4). Swing atrasa os passos ímpares em até meio passo; o repique se encaixa no tempo que sobra.

## Testes

- `node --test estudio/tests/*.test.js` — partes puras e contratos (versão, SHELL, nada externo, sons do gerador existem).
- `estudio/tests/browser-smoke.js` — Chromium: gera os 10 estilos e confere áudio renderizado (audível, sem NaN, pico ≤ 1), toca, edita passo e desfaz, piano roll, arranjo, MIDI ida e volta, gravação com microfone falso, importa WAV, editor, exporta e reimporta o projeto .zip, e o layout no celular (sem rolagem lateral, gaveta do inspetor).
- CI: `.github/workflows/estudio-check.yml`.

## Limites conhecidos

- iPhone/Safari: sem Web MIDI; gravação usa MediaRecorder em AAC (funciona, mas a latência varia — ajuste "Atraso da gravação").
- Gravação não tem monitoramento de entrada (ouvir a própria voz no fone) para evitar microfonia.
- Volume e filtro não têm automação ao longo da música ainda.
- No piano roll a seleção múltipla permite copiar, colar e apagar; mover e alongar continuam sendo por nota.
- Arranjo: blocos de padrão não podem ser cortados no meio.

## Próximos passos sugeridos (prioridade)

1. Mover seleção e editar velocidade por nota no piano roll.
2. Automação (volume, filtro, pan) desenhada no arranjo.
3. Time-stretch simples para encaixar loops importados no BPM (detecção de BPM já tem a base em `EDITOR.transientes`).
4. Aperfeiçoar os controles dos efeitos por faixa.
5. Exportar MP3/OGG direto (MediaRecorder do render ou encoder próprio em JS).
6. Gravar várias tomadas e escolher a melhor (comping).
7. Afinação automática leve na voz (detecção de tom + correção para a escala do projeto).
8. Colaboração em tempo real usando o mesmo padrão de sala do Karaokê (Supabase por RPC, schema próprio).
