# Pulso Estúdio

Estúdio de batidas e trilhas que roda no navegador, no computador e no celular. Tudo em JavaScript puro: sem servidor, sem login, sem biblioteca externa. Instalável (PWA) e funciona sem internet depois da primeira visita.

Abra `estudio/index.html` servido por HTTP (no GitHub Pages: `/estudio/`).

## O que dá para fazer

| Aba | Para quê |
| --- | --- |
| **Batida** | Sequenciador de passos (16, 32 ou 64) com força, repique (rufo de chimbal), chance (batida que toca às vezes), mudo/solo, vários padrões, **Pads** para tocar com o dedo e gravar ao vivo, e o **gerador de ideias** em 10 estilos. |
| **Teclado** | Piano roll das faixas de notas (synth ou sampler): desenhar, mover, alongar, selecionar várias notas, copiar/colar, acordes (tríade/tétrade) na escala, quantizar, transpor, gerar baixo/acordes/melodia e teclado ao vivo (dedo, teclado do computador ou MIDI) com gravação. |
| **Arranjo** | A música inteira: padrões em pistas por compasso, clipes de áudio (voz gravada ou importada), régua para escolher de onde tocar, dividir e duplicar clipes. |
| **Mixer** | Volume, pan, mudo/solo, envios de eco e reverb estéreo baseado no Freeverb, medidores e espectro do master. Cada faixa tem ainda EQ de 3 bandas, filtro, saturação, chorus, bitcrusher, delay ping-pong e **sidechain**. |
| **Sons** | Biblioteca com 65 sons sintetizados e piano e violino acústicos em 9 pacotes (Trap, Boom Bap, Funk BR, House, Lo-fi, Percussão, Efeitos, Instrumentos afinados), importação de áudio, gravação pelo microfone e **editor de onda** (cortar, normalizar, fades, inverter, fatiar em pads por batidas). |
| **Projeto** | Vários projetos, exportação e importação, preferências e teclado MIDI. |

### Selecionar e copiar notas

No Teclado, escolha **Selecionar** e toque nas notas desejadas, ou use **Selecionar todas**. **Copiar notas** guarda a seleção; **Colar notas** coloca a cópia após a última nota selecionada. Se não houver espaço, ou se nada estiver selecionado, cola no início do padrão. Use **Apagar seleção** para remover as notas marcadas; desfazer recupera a edição.

### Gerador de ideias

Estilos: Trap, Drill, Boom Bap, Funk BR (tamborzão), Reggaeton (dembow), House, Lo-fi, Afrobeat, Samba/Pagode e Pop. Cada um ajusta BPM, swing e escala e escreve bateria, baixo/808 (seguindo o kick), acordes e melodia no padrão aberto. A semente aparece no aviso: a mesma semente gera a mesma ideia. Nada é apagado sem dar para desfazer.

### Exportação e integrações

- **WAV** da música ou do loop (16 ou 24 bits), com limitador que garante pico abaixo de −0,3 dBFS.
- **Stems**: cada faixa num WAV separado, num .zip, para mixar em outro programa.
- **MIDI** (.mid): notas e bateria (canal 10, mapa General MIDI) para FL Studio, Ableton, GarageBand, Reaper etc. Também **importa** .mid: vira faixas e padrões no arranjo.
- **Projeto completo (.zip)**: projeto + sons gravados/importados, para backup ou outro aparelho.
- **Teclado/controlador MIDI** (Web MIDI: Chrome, Edge e Android): notas tocam a faixa aberta; CC1/CC74 mexem no filtro e CC7 no volume da faixa selecionada.
- **Compartilhar**: no celular, a exportação abre a folha de compartilhamento (WhatsApp, Drive…).
- **MP3**: converta o WAV no File360 (ferramenta irmã deste repositório).
- **Karaokê em Casa**: o WAV exportado serve de playback (“arquivo do aparelho”).

### Atalhos

Espaço tocar/parar · Ctrl+Z / Ctrl+Shift+Z desfazer/refazer · Ctrl+S salvar · R gravar · M metrônomo · Alt+1…6 abas · no Teclado, Z S X D C V G B H N J M e Q 2 W 3 E R 5 T 6 Y 7 U tocam notas · nos Pads, 1-4, Q-R, A-F, Z-V.

## Onde ficam os dados

- Projetos e sons do usuário: IndexedDB `pulso-estudio` (gavetas `projetos`, `sons`, `prefs`), só no aparelho.
- Cópia de segurança do projeto aberto: `localStorage["pulso:v1:copia"]`.
- Preferências do aparelho (atraso de gravação, contagem, metrônomo, oitava do teclado): `localStorage["pulso:v1:prefs"]`.
- Nada é enviado para servidor. Para levar a outro aparelho: **Projeto → Projeto completo (.zip)**.

## Sons da biblioteca

Os 65 sons sintetizados são gerados por `tools/make-estudio-sounds.js`. Piano e violino usam gravações CC0 da VCSL e VSCO 2 CE; o sampler escolhe a gravação mais próxima de cada nota. Fontes e licenças estão em `sons/LICENCA.md`. Os WAV são baixados sob demanda e ficam em cache; o botão “Guardar todos para usar offline” baixa todos de uma vez.

## Desenvolvimento

```bash
node tools/make-estudio-sounds.js     # regenera estudio/sons/ (determinístico)
node tools/make-estudio-icons.js      # regenera os PNG a partir de icon.svg (Playwright)
node --test estudio/tests/*.test.js   # teoria, modelo, gerador, WAV/MIDI/ZIP e contratos
python3 -m http.server 8766 -d estudio &
node estudio/tests/browser-smoke.js   # ponta a ponta no Chromium, desktop e celular
```

Antes de publicar: rode `checklist-manual.md`. Para continuar o desenvolvimento, leia `CONTINUIDADE.md`.
