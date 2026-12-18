# Checklist manual — Estante

Rode antes de publicar qualquer alteração. Sirva o repositório por HTTP (`python3 -m http.server`) e abra `http://localhost:8000/estante/` — no `file://` o service worker não roda.

## 1. Abertura

- [ ] A página abre sem erro no console.
- [ ] A etiqueta de rede mostra "online".
- [ ] O cabeçalho mostra **Salvo** depois da migração/carregamento.
- [ ] A navegação tem Início, Biblioteca, Repertórios e Ensaio.
- [ ] Sem repertório salvo, a aba Repertórios mostra o texto de lista vazia.

## 1b. Migração, salvamento e recuperação

- [ ] Abrir com dados v3 mantém repertórios, letras, tom, capo, notas, vídeo e ordem.
- [ ] Alterar algo mostra **Salvando…** e depois **Salvo**.
- [ ] Recarregar preserva tudo pelo IndexedDB.
- [ ] Abrir duas abas, alterar na segunda e voltar à primeira mostra o aviso de revisão mais nova com **Recarregar**.
- [ ] Remover uma música mostra **Desfazer**; desfazer restaura na posição anterior.
- [ ] Fechar o aviso sem desfazer e abrir **Lixeira** permite restaurar depois.
- [ ] Arquivar um repertório o identifica no seletor e permite desarquivar.

## 2. Busca

- [ ] Buscar por artista e música no modo **Inteligente** traz resultados e o aviso diz quais fontes responderam (LRCLIB, Vagalume, Deezer e/ou Apple).
- [ ] Abrir um resultado carrega a letra; o rodapé mostra o crédito da fonte.
- [ ] Quando a fonte não devolve letra, aparece a mensagem explicando e os links da faixa.
- [ ] Modo **Trecho** encontra a música por um pedaço da letra (depende só do Vagalume — sem ele disponível, não há como buscar por trecho).
- [ ] Com o Vagalume fora do ar (simule bloqueando `api.vagalume.com.br` nas ferramentas de rede do navegador): os chips **Brasil** e **Trecho** ganham um ponto vermelho; buscar neles mostra a mensagem certa com o botão **Tentar na Inteligente**, e clicar nele repete a busca no modo Inteligente.
- [ ] Ainda com o Vagalume fora do ar, o modo **Inteligente** continua trazendo resultados (via LRCLIB/Deezer/Apple/MusicBrainz).
- [ ] Com LRCLIB e Vagalume fora do ar (bloqueie `lrclib.net` e `api.vagalume.com.br` nas ferramentas de rede), abrir uma música que só veio do catálogo (Apple/Deezer) mostra "Encontrei a música, mas não a letra", o aviso de instabilidade passageira e o botão **Tentar de novo**. Desbloqueie os dois domínios, toque em **Tentar de novo** e a letra abre sem refazer a busca.
- [ ] Depois de uma falha passageira, a busca volta a consultar LRCLIB e Vagalume em até ~20 s, sem recarregar a página.
- [ ] Buscar **estamos de pé**: o primeiro resultado tem letra ("Estamos de Pé - Ao Vivo", Marcus Salles) e abre com **Sincro** disponível.
- [ ] Na mesma busca, abrir "Estamos de Pé — Marcus Salles" de catálogo (sem letra própria): a letra abre, o rodapé diz que veio da gravação ao vivo e a sincronia fica desligada (duração diferente).
- [ ] Abrir "Estamos de Pé" de outro artista (AtituD, Felipe Casttro): a tela sem letra mostra **Letra de Marcus Salles** / **Letra de PIBB Music**; tocar aplica a letra, sem sincronia, e o rodapé avisa que foi escolhida por você. Nada é aplicado sem o toque.
- [ ] No modo **Trecho** com o Vagalume fora, a mensagem explica que procurar por pedaço da letra depende só dele e **não** oferece o atalho para a Inteligente (que também não faz busca por texto).
- [ ] Buscar por um artista brasileiro pouco conhecido traz resultado do **MusicBrainz** com duração preenchida.

## 2b. Busca no que já está no aparelho

- [ ] Com uma música salva no repertório, buscar pelo título traz ela **no topo**, com a etiqueta "no seu repertório".
- [ ] Buscar por um **verso** dessa música também acha, com a etiqueta "na letra · seu repertório".
- [ ] A mesma música vinda da rede não aparece duplicada, e a letra mostrada é a que você salvou/corrigiu.
- [ ] Offline, buscar ainda encontra o que está no repertório e no acervo; a mensagem diz que é do aparelho, sem parecer erro.
- [ ] Com o acervo preenchido (`acervo.json`), buscar por título ou por trecho acha a música com a etiqueta "acervo do site", e ela abre com a letra mesmo sem rede.
- [ ] Abrir um resultado que veio só do catálogo (Apple/Deezer) agora carrega letra pela reserva (acervo ou `lyrics.ovh`); se nenhuma tiver, a mensagem de sempre aparece.

## 3. Letra colada e cifras

- [ ] "Colar letra" abre o texto colado; linhas só com acordes viram cifras.
- [ ] Colar um `.lrc` (com marcas `[00:12.30]`) habilita o botão **Sincro**.
- [ ] Um `.lrc` com linha de acordes mostra as cifras e faz aparecer **Tom** e **Capo**; transpor funciona igual à letra comum.
- [ ] Um `.lrc` com `[Refrão]` e `[Solo]` faz aparecer a tira de seções; os cabeçalhos `[ar:]`/`[ti:]`/`[offset:]` não viram linha na letra.
- [ ] Os controles **Tom** e **Capo** só aparecem quando a música tem cifras.

## 4. Ajustes por música

- [ ] Mudar o tom transpõe as cifras (C +2 vira D).
- [ ] Mudar o capo desloca as cifras para baixo (tom +2 com capo 1 mostra C#).
- [ ] "Anotações" salva o texto e ele aparece na faixa acima da letra.
- [ ] Trocar de música e voltar traz tom, capo, velocidade e anotação de cada uma.
- [ ] Recarregar a página mantém tudo (só vale para músicas do repertório).
- [ ] A lista do repertório mostra as etiquetas de tom e capo.

## 4b. Velocidade automática

- [ ] Numa música com duração conhecida, **auto** acende e a velocidade muda sozinha.
- [ ] Rolando até o fim, a letra termina por volta do tempo da música.
- [ ] Mudar o tamanho da letra com o **auto** ligado recalcula a velocidade.
- [ ] Tocar em −/+ desliga o **auto** e volta ao manual.
- [ ] Numa letra colada sem duração, **auto** pergunta a duração; digitar `3:45` liga o automático.
- [ ] A etiqueta `auto` aparece na lista do repertório.

## 4c. Editar a letra

- [ ] **Editar letra** abre com o texto atual; salvar redesenha a letra na hora.
- [ ] Tom, capotraste, velocidade e anotações continuam iguais depois de salvar.
- [ ] Trocar o título pela edição não cria uma segunda cópia no repertório.
- [ ] Colar um `.lrc` pela edição reativa o botão **Sincro**.
- [ ] Escrever `[Refrão]` e `[Solo]` faz aparecer a tira de atalhos; tocar num deles rola até a seção.
- [ ] A tira some quando a música tem menos de duas seções.
- [ ] Dar nome ao arranjo e escolher **todos os repertórios** atualiza cada ocorrência vinculada, mantendo a posição de cada uma.
- [ ] Escolher **somente este repertório** cria outro arranjo e não altera as demais listas.
- [ ] Cada salvamento aumenta a revisão e o conteúdo anterior permanece no histórico.
- [ ] O lápis ao lado de uma seção salva uma anotação própria e o ponto aparece no atalho.

## 4c.1 Biblioteca e ensaio

- [ ] A Biblioteca mostra uma entrada por arranjo, permite selecionar várias e adicionar em lote.
- [ ] A mesma música pode ter dois arranjos diferentes sem que letras/durações sejam misturadas.
- [ ] A ordem aceita arrastar e continua oferecendo ↑/↓ para teclado e toque.
- [ ] **+ Pausa/nota** entra na ordem com título, duração e detalhes; anterior/próxima pula esse item.
- [ ] Em Ensaio, mudar entre A aprender/Em ensaio/Pronta atualiza o resumo.
- [ ] Iniciar e encerrar um ensaio salva data, estados e resumo; recarregar mantém o histórico.
- [ ] O resumo do repertório mostra prontidão offline, duração e quantidade pronta.

## 4d. Gravação sem travar

- [ ] Segurar o `+` da velocidade durante a rolagem não engasga a letra.
- [ ] O valor ajustado continua lá depois de recarregar a página.
- [ ] Ajustar a velocidade de uma música do repertório não muda a velocidade das outras.

## 4e. Rolagem confiável no palco

- [ ] Com a rolagem ligada, sair do app por ~30 s e voltar: a letra continua de onde estava, **sem salto** e sem parar sozinha.
- [ ] Com **auto** ligado, rolar até o fim: a última linha chega ao rodapé junto com o fim da música, e a rolagem para **ali** — não continua subindo para dentro do espaço em branco.
- [ ] Numa letra curta que cabe na tela, **auto** avisa que não precisa rolar.
- [ ] Depois de parar a rolagem e sair do modo palco, a tela volta a apagar sozinha (wake lock liberado).

## 4f. Navegação entre músicas

- [ ] Tocando a música 2 de 3, buscar e abrir pelos resultados a **mesma** música: apertar › vai para a **3**, não para a 1.
- [ ] Na última música do repertório, apertar › não faz nada — não reabre a música nem volta a letra para o topo.
- [ ] Salvar uma música nova com **+ Repertório**: apertar › vai para a seguinte a ela.

## 5. Repertórios

- [ ] Criar um segundo repertório: o novo abre vazio e o anterior continua intacto.
- [ ] Renomear e duplicar funcionam; a duplicata vem com as mesmas músicas.
- [ ] Mover para a lixeira pede confirmação; ao remover o último repertório, fica uma lista vazia e a original pode ser restaurada.
- [ ] ↑ ↓ mudam a ordem e × remove; a música em execução continua marcada corretamente.
- [ ] O rodapé mostra o número de músicas e a duração estimada.

## 6. Palco

- [ ] **Rolar** desce a letra; a velocidade responde aos botões e às setas ↑ ↓.
- [ ] Tocar na letra durante a rolagem pausa.
- [ ] **Sincro** acompanha a letra temporizada.
- [ ] Com o **Sincro** rodando, encostar na letra **pausa** e não muda o ponto da música.
- [ ] Com o **Sincro** desligado, um toque na linha não liga a sincronia — só aparece a dica do toque duplo.
- [ ] **Toque duplo** numa linha começa a tocar dali (liga o Sincro se estiver desligado); dois toques lentos não contam.
- [ ] Com o **Sincro** rodando, tocar num atalho de seção leva o relógio junto — a letra não volta sozinha para a linha de antes.
- [ ] Com a **rolagem** ligada, tocar num atalho de seção salta na hora.
- [ ] **Modo palco** escurece o papel; a tela não apaga sozinha.
- [ ] ← → trocam de música dentro do repertório.

## 6b. Karaokê

**No navegador (lógica, sem depender de rede real — automatizado em `karaoke-test.js`):**

- [ ] Colar link comum, `youtu.be`, `/embed/`, YouTube Music e id puro extraem o mesmo id; texto sem link ou de outro site não vira id.
- [ ] O envelope do `postMessage` bate com o protocolo do `www-widgetapi.js` do Google (`event`, `func`, `args`, `id`, `channel:"widget"`), sempre para a origem do `youtube-nocookie.com`, nunca `"*"`.
- [ ] Mensagem de origem errada, remetente errado, dado que não é string ou JSON quebrado são rejeitados sem quebrar a página.
- [ ] O relógio extrapola entre entregas e tem teto de 1s; durante um "anúncio" (duração muito diferente da música) a letra congela e volta a andar sozinha quando a duração real reaparece.
- [ ] `videoOffset` e `audioDelay` deslocam a letra na direção certa e não vazam entre músicas ou sessões (offset é por música; delay é do aparelho).
- [ ] Letra sem `.lrc` rola pela fração tocada, não por velocidade; tocar na tela abre uma janela de rolagem manual que a posição automática não briga.
- [ ] `stopAll()` pausa o vídeo sem sair do modo karaokê; trocar de música troca o vídeo **antes** de esperar a busca de letra; trocar para uma música sem vídeo não dispara avanço automático sozinho.
- [ ] Rolar e Sincro ficam desabilitados (não mudos) enquanto o karaokê está ligado.
- [ ] Toque duplo numa linha durante o karaokê comanda o vídeo, não o relógio interno do Sincro.
- [ ] Enter com um botão focado dispara a ação uma vez só (não duas).

**No aparelho, antes da festa (só dá para confirmar tocando de verdade):**

- [ ] Colar o link de um vídeo comum e de um vídeo com karaokê no título; os dois tocam.
- [ ] Um vídeo que **proíbe** embutir mostra erro claro, com jeito de abrir no YouTube.
- [ ] Primeira música do dia: o navegador toca sozinho, ou pede um toque no próprio vídeo — e depois desse toque, dá para trocar de música sem tocar de novo.
- [ ] Caixa de som Bluetooth ligada: calibrar o **atraso** até a letra bater com o que sai da caixa.
- [ ] Microfone Bluetooth pareado **na caixa**, não no celular: música e voz não caem para qualidade de telefone.
- [ ] Projetor espelhando a tela: letra legível de longe, cores batendo com o vídeo por trás.
- [ ] Deixar uma música até o fim: avança sozinha para a próxima (depois da primeira vez tocada manualmente) ou mostra "toque em › para a próxima".
- [ ] Modo avião: o pedal Karaokê avisa que precisa de internet, sem travar o resto do app.

## 7. Arquivos e compartilhamento

- [ ] **Exportar** baixa um JSON com todos os repertórios.
- [ ] **Importar** mostra o diálogo antes de mexer em qualquer coisa, dizendo o que vem no arquivo e o que seria apagado.
- [ ] **Adicionar** mantém os repertórios do aparelho e acrescenta os do arquivo.
- [ ] **Substituir** troca tudo — e só depois de confirmar.
- [ ] Fechar o diálogo no × não importa nada.
- [ ] Importar um export antigo (lista única) também passa pelo diálogo.
- [ ] **Compartilhar** abre o diálogo com o tamanho dos dois links antes de mandar qualquer coisa.
- [ ] **Com as letras**: abrir o link em outra janela oferece "Adicionar" e "Criar novo", o aviso diz que as letras vieram junto, e as músicas recebidas abrem **em modo avião**.
- [ ] **Só a ordem**: o link fica curto, o aviso do outro lado diz que cada letra precisa ser buscada, e o tom/capo/vídeo de cada música chega mesmo assim.
- [ ] Com um repertório grande (~30 músicas com letra), o diálogo mostra o aviso de link longo.
- [ ] **Imprimir** mostra a ordem do show com tom, capo, duração e anotações; a opção "Com as letras" traz uma música por página.

## 8. Offline e instalação

- [ ] Depois da primeira abertura, recarregar em modo avião (DevTools → Network → Offline) mantém o app e o repertório funcionando.
- [ ] A busca offline avisa que não há internet, sem quebrar a tela.
- [ ] O navegador oferece instalar o app (ícone aparece corretamente).
- [ ] Ao publicar uma versão nova, aparece o aviso "Nova versão disponível" com o botão de atualizar.

## 8b. No celular e no tablet

Teste em 360–390 px de largura e num tablet, ou nas ferramentas de dispositivo do navegador.

- [ ] O nome da música aparece no cabeçalho (não pode ficar espremido a zero).
- [ ] O cabeçalho ocupa uma linha só; os botões que não cabem são alcançados arrastando a fileira de lado.
- [ ] **Rolar**, **‹** e **›** aparecem na pedaleira sem precisar arrastar.
- [ ] Os rótulos Vel., Letra, Tom e Capo estão visíveis, dá para saber qual controle é qual.
- [ ] A página não rola de lado em nenhuma tela.
- [ ] Os diálogos (editar letra, colar letra) cabem na tela e rolam por dentro.

## 9. Migração

- [ ] Com um `estante:v2:setlist` antigo no navegador, abrir o app cria o repertório "Repertório" com as mesmas músicas e mantém a chave antiga como backup.

## Ferramentas de palco (4.4.0)

- [ ] Abrir uma música com cifras: o botão de tom mostra o nome (ex.: **G**) e abaixo do título aparece a linha com tom, BPM e duração.
- [ ] Com a música parada, tocar numa cifra abre o desenho; tocar fora, rolar a página ou Esc fecha.
- [ ] Com a rolagem andando, tocar numa cifra só pausa (não abre o desenho).
- [ ] Subir o tom +2 muda o nome (ex.: **A +2**) e as cifras; com capo 2, as cifras voltam às formas de G.
- [ ] **Acordes** mostra um desenho por acorde diferente; as abas Violão, Ukulele e Teclado trocam os desenhos e a escolha fica salva.
- [ ] **Metrônomo** toca e pisca; a tecla **M** liga e desliga.
- [ ] No ♩: **Bater o tempo** mede o BPM; **Guardar nesta música** salva BPM e compasso e a linha da música atualiza.
- [ ] Com contagem de 1 compasso, **Rolar** conta e depois rola; tocar **Rolar** durante a contagem cancela.
- [ ] **Pedaleira**: ensinar uma tecla para **Próxima música** e apertá-la troca de música; **Restaurar padrão** volta às teclas originais.
- [ ] Editar um repertório com data, horário, local e anotações: a linha do show aparece abaixo da barra e a impressão mostra esses dados.
- [ ] Compartilhar o repertório: as anotações do show não vão no link.
- [ ] No celular (390 px): **Acordes** aparece em **Mais** e o metrônomo em **Ajustes**, sem quebrar a pedaleira.
