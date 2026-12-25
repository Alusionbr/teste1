# Mesa de Jogos: guia de continuidade

Leia antes de mexer. Uso do app: [`README.md`](README.md). Roteiro de teste à mão: [`checklist-manual.md`](checklist-manual.md).

## Estado atual (1.0.0)

Prontos: Conquista, Magnata e Ludo, com robôs; motor 3D próprio; mesa pela internet; modo só botões; offline.

**Pendente:** confirmar que `supabase/001_mesa.sql` foi aplicado no projeto Supabase (sem ele, "Abrir a mesa pela internet" mostra um aviso). O SQL foi testado num Postgres 16 local, com o app falando com ele.

**Ainda não conferido:** aparelhos reais (iPhone, Android, TV) e placa de vídeo de verdade. Os testes usaram Chromium com 3D por software.

## Mapa dos arquivos

```txt
jogos/
├── index.html · styles.css      telas, painel, diálogos
├── core.js                      APP_VERSION, preferências, avisos, expor()
├── regras-base.js               PURO: interface dos jogos, sorteio com semente, jogar()
├── regras-ludo.js / regras-conquista.js / regras-magnata.js   PURO: regras e robôs
├── dados-magnata.js             casas, grupos, aluguéis e cartas do Magnata
├── mapa-conquista.js            GERADO por tools/make-conquista-map.js. Não editar.
├── matematica.js · formas.js    vetores, matrizes, malhas 3D feitas por código
├── motor.js                     WebGL2: luz, sombra, água, terreno, partículas, brilho
├── texturas.js · cenarios.js    texturas desenhadas em canvas e os três ambientes
├── palco.js                     câmera, toque, dados, fila de animações
├── cena-ludo.js / cena-conquista.js / cena-magnata.js   tabuleiro e peças de cada jogo
├── som.js                       efeitos por oscilador (nenhum arquivo de áudio)
├── mesa.js                      a partida: lugares, robôs, tempo, pedidos dos celulares
├── sala.js                      chamadas ao Supabase e cifra dos segredos
├── sala-host.js / sala-cliente.js   lado de quem abriu a mesa / de quem entrou
├── paineis.js                   botões de cada fase de cada jogo e "Como se joga"
├── ui.js                        telas e eventos; só liga os módulos
├── qr.js                        QR code em JS puro (igual ao do karaokê)
├── sw.js · offline.js           casco offline
├── supabase/                    001_mesa.sql, desfazer_001.sql, teste_mesa.sql
└── tests/                       ver "Como testar"
```

Scripts sem módulo, carregados em ordem no `index.html`.

## Como uma jogada anda

```txt
botão/toque → Mesa.fazer(j, ação, n)        no aparelho que abriu a mesa
            → Cliente.fazer(ação, n) → sala → Mesa.receber → Mesa.fazer   nos outros
Mesa.fazer → jogar() das regras → estado novo com eventos numerados
          → Palco.receber(estado público): anima cada evento
          → aoAssentar: só agora o painel e o placar mudam
```

## Decisões que não devem ser desfeitas sem motivo

1. **Regras puras.** `regras-*.js` não conhecem tela, rede nem relógio. Todo jogo segue a interface de `regras-base.js`. É o que permite testar centenas de partidas em segundos.
2. **Um aparelho manda.** Celular só pede; quem abriu a mesa confere tudo de novo com as mesmas regras. `n` (número da jogada vista) recusa toque duplo e pedido atrasado.
3. **O painel nunca se adianta ao tabuleiro.** A tela mostra `visto`, o último estado cuja animação terminou. Mostrar o estado novo antes contaria o resultado do dado.
4. **Segredo é cifrado.** Todos os aparelhos baixam o mesmo estado. Cartas e objetivo vão em AES-GCM com a chave que cada aparelho criou e mandou só ao anfitrião. `publico()` nunca leva `rng`, monte, cartas, objetivos ou baralho. O id do aparelho nunca é publicado, só um resumo (`etiqueta`).
5. **Nenhuma biblioteca.** Motor, texturas, sons e modelos são código. Isso mantém o app offline e pequeno.
6. **Todo toque no tabuleiro existe no painel.** Quem usa só os botões (ou leitor de tela, ou aparelho sem WebGL2) joga igual.
7. **Getters com `expor()`** (`core.js`), nunca `Object.assign`: ele copia o valor do getter e o congela.
8. **Banco.** Tabelas só no schema `jogos` (fora da API), RLS sem política; a única porta são as funções `public.jogos_*`. O projeto é dividido com outros aplicativos: não criar tabela em `public`. Só a chave publicável vai no navegador.
9. **Publicar custa dados a todos.** A mesa só republica com novidade ou a cada 30 s.
10. **Versão única:** `APP_VERSION` (`core.js`), `VERSION` (`sw.js`), `data-version` e `?v=` do `index.html`. Alterou qualquer arquivo, suba todos, senão os aparelhos ficam com a versão antiga.
11. **Nomes próprios.** Não usar "War", "Banco Imobiliário" ou "Monopoly", nem copiar tabuleiro, cartas ou arte deles.

## Criar um jogo novo

1. `regras-novo.js`: registre `JOGOS.novo` com a interface descrita em `regras-base.js`. Tudo que acontece vira `evento(e,"nome",{…})`. Escreva o robô junto: é ele que testa as regras.
2. Acrescente o arquivo em `tests/carregar.js` e o id em `tests/regras.test.js` e `tests/contratos.test.js`. Só siga quando os robôs terminarem as partidas.
3. `paineis.js`: `PAINEIS.novo` (botões de cada fase) e `COMO_JOGAR.novo`.
4. `cena-novo.js`: `CENAS.novo` com `montar`, `atualizar`, `animar` e `toque` (interface em `palco.js`). O jogo já funciona só com os botões antes desta etapa.
5. Inclua os arquivos no `index.html` e no `SHELL` do `sw.js`, e suba a versão.

A sala não muda: `mesa.js` e `sala-*.js` não sabem qual jogo está rodando. Jogo com segredo usa `segredo(e,j)`.

## Como testar

```bash
node --test jogos/tests/*.test.js             # regras, contratos: sem navegador
python3 -m http.server 8790 &                 # na raiz
node jogos/tests/navegador-partida.js         # partidas inteiras pelos botões + toque no 3D
node jogos/tests/navegador-sala.js            # vários aparelhos numa mesa, banco simulado
```

SQL: instruções no topo de `supabase/teste_mesa.sql`. Com o banco local pronto, `MESA_PSQL=jogos_teste node jogos/tests/navegador-sala.js` roda a mesa inteira contra o SQL de verdade.

O mapa e os ícones são gerados por `tools/make-conquista-map.js` e `tools/make-jogos-icons.js` (dependências anotadas no topo de cada um).

## Limites conhecidos

- Se o aparelho que abriu a mesa fechar a página, a partida para até ele voltar.
- Cada jogada leva cerca de 1 a 2 segundos para chegar aos outros aparelhos (consulta periódica, sem conexão permanente).
- Num aparelho dividido, as cartas do Conquista de quem está na vez ficam visíveis a quem olhar a tela. O objetivo só aparece enquanto se segura o botão.
- Quem abriu a mesa poderia, com ferramentas de programador, ver tudo. É jogo entre conhecidos, não aposta.
- Navegador sem WebGL2 joga só pelos botões.

## Ideias, em ordem de valor

1. Transferir a mesa para outro aparelho no meio da partida (o karaokê já faz: `karaoke/sala-host.js`, convite de transferência).
2. Mais jogos: damas, dominó, trilha, corrida de cavalos, batalha naval (usa segredo).
3. Voz por WebRTC ou frases prontas para quem joga longe.
4. Histórico de vitórias da turma.
5. Robôs com níveis de dificuldade.
6. Repetir a última jogada; câmera de cinema nas viradas.
7. Missões e mapas alternativos do Conquista; tabuleiros temáticos do Magnata.
