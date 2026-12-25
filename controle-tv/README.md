# Controle TV

Controle remoto de TV para iPhone, com widget de botões na tela de início. Os comandos vão direto do iPhone para a TV, pelo Wi-Fi de casa. Não usa servidor, conta nem computador ligado.

## TVs atendidas

| TV | Como conecta | Primeiro uso |
|---|---|---|
| Samsung com Tizen (2016 em diante) | WebSocket, portas 8001 e 8002 | Aceitar o pedido que aparece na TV |
| Philco e outras com Roku TV | HTTP, porta 8060 | Nada, ou ativar o controle por aplicativos na TV |
| Philco e outras com Android TV / Google TV | TLS, portas 6466 e 6467 | Digitar o código que aparece na TV |

Não atende TVs sem sistema inteligente, nem as com sistema próprio do fabricante que não seja um dos três acima.

## Compilar pelo GitHub (sem Mac)

1. Cada mudança enviada nesta pasta dispara o fluxo **Controle TV (iPhone)**, em `.github/workflows/controle-tv.yml`.
2. Em **Actions**, abra a execução e baixe o arquivo **ControleTV**. Dentro dele vêm o `ControleTV.ipa` e uma imagem da tela.

Num Mac: `brew install xcodegen`, `xcodegen generate` e abrir o `ControleTV.xcodeproj`.

## Instalar no iPhone pelo Windows

1. Instale o Sideloadly pelo site oficial, sideloadly.io.
2. Ligue o iPhone no cabo, arraste o `ControleTV.ipa` para o Sideloadly, entre com o seu Apple ID e inicie. Não marque nenhuma opção de remover extensões: o widget é uma extensão.
3. No iPhone: Ajustes > Geral > VPN e Gerenciamento de Dispositivo > confiar no seu Apple ID.
4. No iPhone: Ajustes > Privacidade e Segurança > Modo de Desenvolvedor > ativar e reiniciar.

Com Apple ID gratuito o app vale 7 dias. Depois é só repetir o passo 2, sem apagar o app, para não perder as TVs salvas.

## Usar

1. Abra o app, toque em **Procurar TVs** e permita o acesso à rede local.
2. Adicione a TV e aperte uma tecla para fazer a primeira conexão.
3. Segure a tela de início, toque em **Editar > Adicionar Widget** e escolha **Controle TV**.
4. Segure o widget, toque em **Editar Widget** e escolha a posição da TV na lista e o nome.

## Problemas comuns

- **Nenhuma TV encontrada:** TV e iPhone precisam estar na mesma rede. Rede de convidados costuma isolar os aparelhos.
- **Samsung recusou:** na TV, abra Gerenciador de conexão de dispositivos e permita o Controle TV.
- **Roku bloqueou:** Configurações > Sistema > Configurações avançadas do sistema > Controle por aplicativos móveis > Ativado.
- **Não liga pelo app:** depende do modelo. Muitas TVs desligam o Wi-Fi quando apagam.
