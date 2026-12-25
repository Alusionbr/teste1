# Continuidade do projeto

Leia este arquivo antes de mexer no código. Ele diz como o projeto funciona, em que pé está e o que falta.

## Situação em 24/12/2026

- Versão 1.0.0 escrita: app, widget, testes e compilação automática.
- Compila sem erros no GitHub (Xcode 16.4), o IPA é gerado com o widget dentro e os 10 testes passam no iPhone simulado.
- **Ainda não foi instalada num iPhone nem testada numa TV de verdade.** A aparência também não foi conferida: a imagem `tela.png` vem no pacote da compilação.
- O código está na ramificação `controle-tv`, ainda fora da `main`.
- Aparelhos do dono: TV Samsung, TV Philco (sistema ainda não informado), iPhone e PC com Windows.

## Próximos passos, em ordem

1. Conferir a `tela.png` que vem no pacote da compilação.
2. Instalar no iPhone e testar na Samsung.
3. Testar na Philco e anotar aqui qual é o sistema dela.
4. Testar o widget com o app fechado.
5. Juntar a ramificação `controle-tv` na `main`.

## Onde fica

Pasta `controle-tv/` do repositório `teste1`, que também guarda outros apps. Não mexa nas outras pastas. O fluxo de compilação fica na raiz, em `.github/workflows/controle-tv.yml`.

## Mapa do código

| Pasta | Conteúdo |
|---|---|
| `Nucleo/` | Comunicação com as TVs. Compilado no app e no widget |
| `Nucleo/Central.swift` | Porta única dos comandos. Tudo passa por aqui |
| `Nucleo/Tecla.swift` | Código de cada tecla em cada sistema, e os aplicativos |
| `Nucleo/ControleSamsung.swift`, `ControleRoku.swift`, `ControleAndroid.swift` | Um arquivo por sistema |
| `Nucleo/ConexaoSegura.swift`, `Proto.swift`, `Certificado.swift` | Base do Android TV |
| `Nucleo/Descoberta.swift` | Busca de TVs na rede |
| `Nucleo/Intencoes.swift` | O toque no widget |
| `App/` | Telas e estado (`Modelo.swift`) |
| `Widget/` | Os três tamanhos de widget |
| `Testes/` | Testes do núcleo |
| `project.yml` | Definição do projeto. O `.xcodeproj` é gerado, não editar nem enviar |

Para atender outra marca: criar um tipo que siga o protocolo `ControleRemoto`, acrescentar um caso em `Sistema`, os códigos em `Tecla`, a criação em `Central` e a identificação em `Descoberta`.

## Decisões que não devem ser desfeitas sem motivo

- **O toque no widget usa `AudioPlaybackIntent`.** Com ele o iOS executa o comando no processo do app. O widget usa assim as TVs, as chaves e a permissão de rede do app, sem App Group, que é frágil em instalação com conta gratuita.
- **O widget escolhe a TV pela posição na lista**, porque ele não consegue ler os dados do app.
- **A busca testa endereço por endereço.** SSDP e multicast exigem autorização especial da Apple.
- **O sinal de ligar vai só para o endereço da TV**, pelo mesmo motivo. Por isso ligar pode falhar em alguns modelos.
- **O certificado das TVs não é validado por autoridade**, porque elas geram o próprio. A exceção vale só para o endereço da TV. O app não deve mandar dado pessoal por essas conexões.
- **Chaves e tokens ficam no Keychain**, com acesso depois do primeiro desbloqueio, para o widget funcionar.
- Sem bibliotecas externas.

## Limites conhecidos

- Samsung anterior a 2016 usa outro protocolo e não funciona.
- Android TV sem o nome do Chromecast na rede é identificada pelo IP. Se o roteador trocar o IP, é preciso adicionar de novo.
- Roku não tem teclas de número nem de fonte.
- Os códigos de aplicativo da Samsung mudam conforme o ano. A lista está em `AppTV`.
- O app só conhece redes com final de 1 a 254 (o padrão dos roteadores domésticos).

## Regras do projeto

- Código, telas, documentos e mensagens de commit em português.
- Atualizar este arquivo no fim de cada etapa: o que mudou, o que foi testado e o próximo passo.
- Nunca enviar senhas, Apple ID ou chaves para o repositório.
