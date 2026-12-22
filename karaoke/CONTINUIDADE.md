# Karaokê em Casa — guia de continuidade

Documento para quem for assumir o projeto (pessoa ou outra ferramenta): o que existe, o que foi feito e por quê, como testar, o que está pendente e onde procurar melhorias. Complementa o `README.md` (uso), o `checklist-manual.md` (roteiro de teste) e a seção "Karaokê em Casa" do `CLAUDE.md` da raiz (regras do projeto).

## 1. O que é

Karaokê da família em JavaScript puro (sem bibliotecas, sem build), PWA que funciona offline. Uma **tela** (TV, projetor ou computador) é o palco; os **celulares** viram controle remoto por uma sala no Supabase. Playlists com playback do YouTube, YouTube Music, Spotify ou arquivo do aparelho, e letra sincronizada (LRC) opcional.

- Pasta: `karaoke/` · Site: GitHub Pages publica a `main` (mudança só aparece depois do merge).
- Dados: IndexedDB no aparelho da tela (cópia no localStorage) + backup em arquivo. A sala no Supabase guarda só dados passageiros (comandos 1 dia, salas 2 dias).
- A migração `003_transferencia_tela.sql` adiciona a troca segura do token da tela; ela já foi aplicada ao projeto Supabase usado pelo app. Ao configurar outro projeto, aplique `001_sala.sql`, `002_catalogo.sql` e `003_transferencia_tela.sql`.

## 2. Mapa rápido do código

| Arquivo | Para quê |
|---|---|
| `core.js` | `APP_VERSION`, utilidades, rede (`fetchSafe`, `fetchRetrying`), saúde das fontes (`markSource`/`sourceCoolingDown`), `saveSoon` |
| `estado.js` | modelo de dados e `normalizarDados` (nunca lança; descarta lixo) |
| `biblioteca.js` / `playlists.js` / `familia.js` | músicas, playlists, cantores e rodízio |
| `letras.js` | LRCLIB → lyrics.ovh, `acharLetra`, `buscarLetras`, oEmbed |
| `busca-youtube.js` | busca de vídeos (chave oficial → serviços Piped), **pontuação e escolha automática** (`pontuarVideo`, `resolverPlayback`), `lerListaDeMusicas` |
| `sala-cliente.js` | quem está na sala sem ser a tela: `CT`, consulta, permissões, `comando`, `enviarPedidos` (controle e app) |
| `convidado.js` | barra da sala dentro do app e envio de playlist para a festa |
| `auto-adicionar.js` | "Adicionar pelo nome" na tela: vídeo + letra + playlist, trocar, tirar |
| `verificar-youtube.js` | `YouTubeBase`: confere se um vídeo toca fora do YouTube |
| `fontes.js`, `fonte-youtube.js`, `fonte-spotify.js` | interface comum de playback (protocolo `postMessage` falado à mão) |
| `palco.js` | fases vez → cantando → nota → fim; `fundoEfetivo` (letra do vídeo ou do app); comandos de teclado |
| `sala.js` / `sala-host.js` | cliente RPC; tela da festa (publica estado, aplica comandos, **permissão para mudar a fila**) |
| `controle.html` / `controle.js` | página do celular |
| `telas.js` / `ui.js` | desenho / eventos da tela principal |
| `sw.js` | cache do casco (lista `SHELL`) |
| `tests/` | ver seção 5 |

Scripts são carregados em ordem no HTML, sem módulos. Arquivo novo entra no `index.html` (e `controle.html` se o celular usa) **e** no `SHELL` do `sw.js`.

## 3. Histórico do que foi feito (versões)

A versão é única: `APP_VERSION` (`core.js`) = `VERSION` (`sw.js`) = `data-version` e todos os `?v=` de `index.html` e `controle.html`. `tests/contracts.test.js` falha se divergirem. **Mexeu em qualquer arquivo do app? Suba a versão nos quatro lugares**, senão o service worker segue servindo o antigo.

| Versão | O que entrou |
|---|---|
| 1.0.27 | **Vídeo do aparelho e QR do projeto** (reaplicados dos PRs #68 e #71). MP4/WebM de até 80 MB como playback `arquivo` com `video:true` (`temVideoNoPalco`), no mesmo elemento `#audioPlayer`: sem anúncio e sem internet; não vai no backup nem na transferência, e a tela que assume a sala avisa. `convite-projeto.js` mostra o QR de `projeto.html` só no fim da playlist, à esquerda; o QR da sala fica à direita. |
| 1.0.26 | **Editar com a música tocando.** ✏️ no palco (ou tecla E) abre o editor por cima: título, artista, letra e ajuste entram na hora (`atualizarMusicaDaVez`) sem recriar o iframe; playback novo vale na próxima vez ou em **Aplicar agora** (`playbackDaVezMudou`). Trocar playback na tela de erro não fecha mais a festa. A permissão "editar" passou a valer: celular manda `pedir` com `modo:"editar"` e a tela mostra **Desfazer** por 10 s. "A seguir" nos últimos 20 s e QR da sala nas telas de vez, aplausos e fim. |
| 1.0.25 | **Navegar sem sair da sala.** `sala-cliente.js` (consulta, permissões, comandos e envio em lista) saiu de `controle.js` e serve às duas páginas. `convidado.js` põe a barra da sala em todas as abas do app (música atual, ⏯ ⏭, Controle, Sair) e **Enviar esta playlist para a sala**: até 30 por vez, um pedido por vez, guardando em `karaoke:convidado:envio` o que já foi aceito. A sala fica em `karaoke:convidado`; quem é a tela da festa nunca vê a barra. |
| 1.0.24 | **A festa não para.** Aplausos seguem sozinhos (`prefs.avancoAuto`, 10 s) e erro de playback pula em 30 s (`Avanco`, `iniciarAvanco` em `palco.js`; nunca no Cantar sozinho). Começar abre o palco na hora: música sem vídeo é procurada na vez dela (`procurarVideoDaVez`) e as próximas em segundo plano (`prepararRestoDaFesta`); troca a regra da 1.0.23 de esperar a playlist inteira. Pedido novo ou Começar no "Fim da playlist" retoma (`retomarFesta`). **Fila em rodízio** por pessoa (`posicaoNoRodizio`, puro; `item.pedidoPor`; `prefs.rodizio`). Busca: saíram três serviços mortos (521, 502, 410) e entrou `pipedapi.ducks.party`; `tests/busca-real.js` mede quais estão vivos. Estado da sala republicado a cada 30 s em vez de 10 s, e na hora quando a música pula ou chega um celular. Erro repetido pelo player não reinicia a contagem. |
| 1.0.23 | Fluxo rápido: celular prepara/salva o melhor vídeo e envia playlist inteira; lote de até 30; envio parcial conserva pendências. Pedidos de biblioteca sem fonte e busca pela letra escolhem vídeo automaticamente. Adição rápida não cria letra sem playback na fila. Listas antigas são preparadas antes de abrir palco; modo de áudio por fora exige escolha explícita (`audioExterno`). Setas navegam, Enter ativa botões; fontes/ajustes avançados recolhidos. `browser-fluxo.js` na CI cobre escolha→pedido→fonte YouTube e navegação. |
| 1.0.21 | Revisão da recuperação: avanço do relógio de outra mídia renova o prazo de resposta sem mexer no relógio da letra; silêncio/relógio congelado continuam com limite. Mensagens só de volume/metadados não limpam a proteção de término de outra mídia. |
| 1.0.20 | Sessão opcional do YouTube no navegador da tela (`prefs.youtubeSessao`, padrão desligado): player em youtube.com, recuperação conserva origem, mudança só na próxima carga. Login externo no YouTube; app não recebe credenciais nem verifica Premium. Fim sem identidade após outra mídia identificada não encerra a fila. |
| 1.0.19 | **Permissões do anfitrião** (`permissoes.js`, puro): ações pedir/fila/pular/tocar/playback/editar, cada uma `todos`/`cantor`/`anfitriao`; 3 níveis prontos (Festa livre, Só quem canta, Só o anfitrião), ajuste fino e **silenciar aparelho por nome**; substitui `prefs.pularFila` (migrado). A tela confere de novo ao receber; o celular desliga os botões e avisa. **Transferência por convite**: "Passar a sala para outro aparelho" gera QR + link `index.html#assumir=CODIGO.CONVITE` (5 min, uso único) e a troca é automática, sem digitar código nem aprovar; convite errado/vencido cai na aprovação manual. Celular ganhou "Usar este aparelho como tela da festa" e o aparelho antigo "Abrir como controle". |
| 1.0.18 | Traz por cima da 1.0.17 o que a antiga linha 1.0.12 tinha: **Ajustes → Diagnóstico** (relatório copiável com o gravador de mensagens do player, incluindo `video_id`), conferência de vídeo em **fila, com cache de 15 min** e esperando a música acabar nesta tela (o lote também espera), **letra sincronizada só da mesma gravação** (`ajustarLetraAoVideo`, ±8 s; senão entra como "letra sem tempo") com `playback.duracao`, **legendas do YouTube descarregadas** quando a letra do app está ligada, fundo padrão "só o vídeo" volta uma única vez (`prefs.fundoV12`) e catálogo com limite (2 salvos conferidos, 6 s; um envio por vídeo por sessão; aviso de catálogo fora do ar uma vez). **Não** reintroduz a detecção de anúncio por duração: vale o filtro por mensagem da 1.0.17. |
| 1.0.17 | **Conserto: "não toca nada"**. Na 1.0.16 uma única mensagem do player com `videoData.video_id` diferente (resto do vídeo anterior depois do `cue`, ou outra mídia) ligava `emAnuncio` e **todas as mensagens seguintes sem `videoData` eram descartadas**: o app nunca via o play, o relógio ficava parado e em 12 s aparecia "O YouTube demorou para responder". Agora mensagem de outro id é ignorada **só aquela vez**, sem estado preso. Controles nativos do YouTube só no modo de recuperação (no uso normal `controls=0`, `disablekb=1`). Transferência de tela com música ativa mantém a posição (`seekTo` pendente vai quando o player fica pronto). Testes: player falso manda `videoData` e mensagens atrasadas do vídeo anterior; cenário de transferência com música ativa. |
| 1.0.16 | Mudança de duração deixa de marcar anúncio. A tela mostra os controles nativos quando o vídeo demora a começar. Depois de um aviso de demora, o player ainda pode recuperar sozinho. |
| 1.0.15 | Se o player do YouTube não responder, o palco tenta a URL alternativa com os controles nativos. O aviso também dá acesso ao vídeo direto no YouTube. |
| 1.0.14 | O palco dá até 12 s para o playback do YouTube avançar e oferece nova tentativa. Todos podem usar os controles da música. Sugestões entram no fim e a tela decide se os celulares podem pular ou reordenar. |
| 1.0.13 | Troca da tela principal pelo código da sala: o aparelho atual aprova, a fila/letras são transferidas de forma criptografada e a nova tela retoma a música do ponto salvo. Migração adicional `003_transferencia_tela.sql`. |
| 1.0.2 | Base: playlists, letra sincronizada, sala e controle pelo celular (a que estava na `main` antes do PR #64) |
| 1.0.3 | **Cantar sozinho**: `P.solo`, placar pessoal (`placar.js`), recorde, sem precisar de cantores |
| 1.0.4 | **Celular põe/troca playback e toca** (tocar agora / a seguir / fila) via comando `pedir` com `dados.modo` e `dados.playback`; `verificar-youtube.js` extraído |
| 1.0.5 | **Modo "só o vídeo do YouTube"** (padrão, `prefs.fundo="tela"`), letra do app liga/desliga sem recarregar o vídeo; música só com o link |
| 1.0.6 | **Busca de vídeos dentro do app** (`busca-youtube.js`): chave oficial opcional, senão serviços Piped em paralelo com descanso de 20 s por instância |
| 1.0.7 | Editor e celular já abrem listando os vídeos do playback (duração parecida primeiro, `diferencaDuracao`) |
| 1.0.8 | **Adicionar pelo nome**: o app escolhe o melhor vídeo sozinho, confere se toca, busca a letra; **adicionar várias de uma vez** (lote até 30); celular mostra o vídeo escolhido e pede na fila |
| 1.0.9 | **Trava do cantor**; "Só as minhas músicas"; **letra por música** (`musica.letraDe`); tela busca a letra de músicas pedidas pelo celular |
| 1.0.12 | Minha lista no celular: preparar, selecionar e enviar músicas para a fila, mesmo antes de entrar numa sala. Pedido com playback também contribui imediatamente para o catálogo compartilhado; se a tela já tinha outra fonte para a música, ela continua preservada. |
| 1.0.11 | Catálogo entre salas no Supabase (002_catalogo.sql). A tela contribui ao salvar e o celular consulta antes da busca externa. Conferir disponibilidade e qualidade das contribuições durante o uso. |
| 1.0.10 | O ciclo de fundos parte do fundo visível. A fila envia os identificadores dos cantores para filtrar solos e duetos. As páginas usam a cor do manifesto durante a atualização. |

Os PRs/commits têm o detalhe (`git log -- karaoke/`). O PR #64 reúne 1.0.3 a 1.0.10.

## 4. Decisões importantes e por quê

1. **Sem script de terceiro.** YouTube e Spotify por `<iframe>` criado por JS depois de um gesto; protocolo falado à mão, `targetOrigin` explícito, confere `origin` **e** `source`. Nunca carregar `iframe_api`.
2. **O celular só pede, a tela decide.** Lista fechada de comandos (`karaoke_comando`). Tudo novo desde a 1.0.4 foi feito com campos opcionais em `pedir`/`pedir_nova`, sem mexer no SQL.
3. **Trocar a camada da letra nunca recria o iframe** (o vídeo soluçaria). Só CSS (`#palco[data-fundo=…]`). Durante a reprodução normal, o player do YouTube fica sem interação por toque. Na recuperação, os controles nativos ficam acessíveis.
4. **Resultado de busca Piped não garante que o vídeo toca embutido.** Quem escolhe confere com `YouTubeBase.verificar` (player invisível, ~1,5 s). Com a chave oficial a busca já filtra (`videoEmbeddable=true`).
5. **Escolha automática nunca esconde a dúvida**: toda música adicionada pelo nome volta com "Trocar vídeo" e "Tirar"; pontuação baixa vira "confira se é este mesmo".
6. **Ordem da fila**: pedidos entram em rodízio por pessoa (`posicaoNoRodizio`); só a posição do item novo é decidida, nunca a ordem existente nem a música atual. `prefs.rodizio=false` volta à ordem de chegada. As permissões governam quem pode pular ou reordenar.
7. **Letra por música** (`letraDe`): a preferência do aparelho (`prefs.fundo`) é só a base e nunca muda por causa de uma música (`fundoEfetivo()`).
8. **Acervo da família mora no aparelho** (backup/link compartilhado). **Não commitar letras no repositório**: o site é público e letra é obra protegida.
9. **Sem dado de exemplo** na biblioteca.
10. **Fonte que falhou é poupada por 20 s, nunca para sempre** (`sourceCoolingDown`).

## 5. Como testar

Servidor local (porta 8765) e, a partir da raiz do repositório:

```bash
python3 -m http.server 8765 -d karaoke &        # em segundo plano
node --test karaoke/tests/*.test.js              # unidade/contrato (≈70 testes, sem rede)
node karaoke/tests/browser-uso.js                # 38 cenários de uso real (Playwright, rede simulada)
node karaoke/tests/browser-fluxo.js              # preparar, enviar e navegar por setas
node karaoke/tests/browser-festa.js              # a festa anda sozinha (cenários independentes, em paralelo)
node karaoke/tests/browser-convidado.js          # app dentro da sala (TV e celular separados)
node karaoke/tests/browser-edicao.js             # editar com a música tocando, a seguir, QR no palco
node karaoke/tests/browser-arquivo.js            # áudio e vídeo do aparelho, sem internet (precisa de ffmpeg)
node karaoke/tests/browser-projeto.js            # QR e página do projeto
node karaoke/tests/busca-real.js                 # internet real: serviços de busca vivos
node karaoke/tests/browser-smoke.js              # caminho feliz em 3 tamanhos de tela + Supabase real
node karaoke/tests/sala-real.js                  # sala e transferência contra o Supabase real (se mexer no SQL)
```

- Os testes de navegador simulam YouTube, Spotify, Piped e LRCLIB por rotas do Playwright; nada depende da internet para passar (o smoke usa uma sala em memória por padrão).
- Não rode dois testes de navegador escrevendo na mesma pasta de saída ao mesmo tempo.
- O teste de uso leva cerca de 1,5 a 2 minutos.

## 6. O que NÃO foi testado (precisa de aparelho real)

- TV/projetor de verdade e navegador de TV.
- iPhone: o primeiro vídeo da sessão pode pedir um toque no player.
- Spotify logado (sem login toca só 30 s de prévia).
- Dois ou mais celulares reais com a ordem protegida e liberada (o teste simula os comandos, não os aparelhos).
- Busca com a internet real depois de semanas: os serviços Piped públicos mudam e caem.

## 7. Pendências e ideias de melhoria (por onde começar a varredura)

Fragilidades conhecidas:
- **Serviços Piped públicos** (`INSTANCIAS_BUSCA`): podem cair ou sair do ar; hoje a reserva é link colado ou a chave grátis do YouTube. Vale reavaliar a lista e a ordem periodicamente com `node karaoke/tests/busca-real.js [candidatos]`. Em 22/12/2026 só dois serviços respondiam.
- **Pontuação dos vídeos** (`pontuarVideo`): pesos e listas de palavras são heurística; ajustar com exemplos reais de erro (o teste `busca.test.js` é o lugar para fixar cada caso).
- **Trava por nome**: dois celulares com o mesmo nome se confundem; nome sem cantor correspondente na tela não tem dono. Ideia: identificar por `idDoAparelho()` e associar ao cantor.
- Letra buscada automaticamente (celular e lote) pode ser de outra gravação; a sincronia só é confiável com duração parecida.
- O lote só existe na tela; no celular é um nome por vez.

Ideias sem dono:
- Importar playlist de karaokê do YouTube (testado: o serviço público devolveu a playlist vazia, por isso não foi feito).
- Lote no celular; revisão/edição de várias músicas de uma vez.
- Exportar/importar só o "acervo" (músicas + vídeos) sem playlists e placar.
- Acessibilidade (foco, contraste, tamanhos de toque) na página do celular.
- Medir desempenho do palco em TV fraca (um `requestAnimationFrame` só).

## 8. Como publicar

1. Branch de trabalho → commit → push.
2. Abrir PR para a `main` (o PR #64 reúne as versões 1.0.3 a 1.0.10; enquanto estiver aberto, novos commits na mesma branch entram nele).
3. **Dar merge**; o site (GitHub Pages) atualiza em 1–2 minutos; nos aparelhos aparece o aviso "Atualizar".
4. Conferir a versão em Ajustes.

## 9. Armadilhas já encontradas

- Resultado de busca não é "toca fora do YouTube" (clipes oficiais costumam ser bloqueados).
- O oEmbed do YouTube devolve 200 mesmo para vídeo bloqueado.
- Teste de uso: digitar um texto como "link inválido" agora vira busca (use `https://exemplo.com/video`).
- Em testes, `deepEqual` entre contextos do `vm` falha por referência; compare `length` ou JSON.
- Clicar num botão que some logo depois (ex.: "Tirar") pode dar timeout; espere a contagem diminuir antes do próximo clique.
- `navegacao.js` para as setas na captura do documento: quem precisa ouvi-las (contagem do erro) escuta na `window`, em captura.
- "Nova música" leva o foco ao primeiro campo 50 ms depois de abrir; o teste espera esse foco antes de digitar (era a causa provável de falha intermitente na CI: a música nascia com outro nome).
- Esquecer de subir a versão nos quatro lugares deixa o aparelho preso na versão antiga.

## 11. Diagnóstico (1.0.18)

`diagnostico.js` mede sala, LRCLIB, miniaturas do YouTube e busca, mostra o gravador de mensagens do player (`FonteYouTube.diagnostico()`: maior intervalo, mensagens de outro vídeo ignoradas, vezes em que a letra teria parado, últimas 40 mensagens com `video_id`) e os últimos avisos/erros. **Peça o relatório copiado quando algo travar**: ele separa internet (nenhuma mensagem, intervalos longos), bloqueio (`onError` 101/150), buffering (estado 3 com tempo parado) e mídia de outro vídeo (`video_id` diferente). Pendente: votos no catálogo (`karaoke_catalogo_reportar`, mexe no Supabase).
