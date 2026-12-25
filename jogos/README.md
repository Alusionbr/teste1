# Mesa de Jogos

> **Quem for continuar o projeto: comece por [`CONTINUIDADE.md`](CONTINUIDADE.md)** (decisões, como testar, o que falta, ideias).

Jogos de tabuleiro em 3D no navegador, para jogar com todo mundo na mesma sala ou cada um na sua casa. Sem instalar nada, sem conta e sem anúncio.

Publicado em: <https://alusionbr.github.io/teste1/jogos/>

| Jogo | Estilo | Jogadores | Onde se joga |
|---|---|---|---|
| 🌍 **Conquista** | Tropas, dados e objetivo secreto num mapa de 48 territórios | 2 a 6 | Mesa de guerra numa biblioteca à luz de velas |
| 🏙️ **Magnata** | Compra de destinos do Brasil, aluguel, casas, hotéis, leilão e troca | 2 a 6 | Cobertura de um prédio ao entardecer |
| 🎲 **Ludo** | O clássico, com capturas e casas seguras | 2 a 4 | Piquenique no jardim |

Nomes, mapa, cartas e visual são próprios: War e Banco Imobiliário são marcas registradas e não aparecem no app.

## Jeitos de jogar

1. **Num aparelho só.** Escolha o jogo, acrescente pessoas em **Alguém neste aparelho** e robôs em **Robô**. O aparelho passa de mão em mão.
2. **Juntos, com a TV de tabuleiro.** Abra na TV ou no computador, tire o seu nome da lista, toque em **Abrir a mesa pela internet** e mostre o QR. Cada um joga pelo próprio celular; cartas e objetivo secreto só aparecem no celular do dono.
3. **Cada um na sua casa.** Abra a mesa e mande o link ou o código de 6 letras. Todos veem o mesmo tabuleiro em 3D.

Dá para misturar: gente na sala, gente longe e robôs na mesma partida.

**O aparelho que abriu a mesa precisa continuar com a página aberta**: é ele que toca a partida. Se recarregar, a partida volta de onde parou.

## Durante a partida

- **Tabuleiro:** arraste para girar (no Conquista, para mover o mapa), pinça ou roda do mouse para aproximar. Tudo que se toca no tabuleiro também dá para escolher pelo painel.
- **Celular fraco ou só como controle:** menu ☰ → **Só os botões, sem o tabuleiro 3D**. A qualidade do 3D também cai sozinha se o aparelho engasgar.
- **Alguém saiu?** O robô joga por essa pessoa. Ela volta abrindo o mesmo link. Para outra pessoa assumir: ☰ → **Dar o lugar**, e quem entrar em seguida fica com ele.
- **Tempo por jogada** (opcional, no preparo): quando estoura, o robô joga aquela vez.
- **Reações** 👏 😂 🔥 aparecem em todas as telas.
- **Como se joga:** ☰ → **Como se joga**.

## Offline e dados

Depois da primeira visita, abre e joga sem internet (menos a mesa pela internet). A partida fica guardada no próprio aparelho. Pela sala passam só o nome digitado, a cor e as jogadas; as mesas são apagadas sozinhas depois de um tempo.

## Rodar no computador

```bash
python3 -m http.server 8790        # na raiz do repositório
# abra http://localhost:8790/jogos/
```

## Ativar a mesa pela internet

As salas usam o mesmo Supabase do Karaokê, numa gaveta separada (schema `jogos`). É preciso aplicar **uma vez** [`supabase/001_mesa.sql`](supabase/001_mesa.sql) no editor SQL do projeto. Sem isso, o app avisa e o resto funciona. `supabase/desfazer_001.sql` remove tudo.
