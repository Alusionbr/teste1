import SwiftUI

struct TelaPrincipal: View {
    @EnvironmentObject private var modelo: Modelo
    @State private var mostrandoTVs = false
    @State private var mostrandoTeclado = false
    @State private var mostrandoNumeros = false

    var body: some View {
        ZStack {
            Tema.corpo.ignoresSafeArea()
            if modelo.tv == nil {
                TelaVazia { mostrandoTVs = true }
            } else {
                controle
            }
        }
        .overlay(alignment: .top) { aviso }
        .animation(.easeInOut(duration: 0.2), value: modelo.aviso)
        .sheet(isPresented: $mostrandoTVs) { TelaTVs() }
        .sheet(isPresented: $mostrandoTeclado) {
            TelaTeclado().presentationDetents([.height(210)])
        }
        .sheet(isPresented: $mostrandoNumeros) {
            TelaNumeros().presentationDetents([.height(420)])
        }
        .sheet(item: $modelo.pareando) { TelaPareamento(tv: $0) }
    }

    private var controle: some View {
        GeometryReader { espaco in
            let lado = min(espaco.size.width - 40, espaco.size.height * 0.36, 300)
            VStack(spacing: 14) {
                topo
                Spacer(minLength: 0)
                Direcional()
                    .frame(width: lado, height: lado)
                Spacer(minLength: 0)
                navegacao
                volumeECanal
                reproducao
                aplicativos
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 10)
        }
    }

    private var topo: some View {
        HStack(spacing: 12) {
            Menu {
                ForEach(modelo.tvs) { tv in
                    Button {
                        modelo.selecionar(tv)
                    } label: {
                        if tv.id == modelo.tv?.id {
                            Label(tv.nome, systemImage: "checkmark")
                        } else {
                            Text(tv.nome)
                        }
                    }
                }
                Divider()
                Button("Gerenciar TVs", systemImage: "tv") { mostrandoTVs = true }
            } label: {
                HStack(spacing: 6) {
                    Text(modelo.tv?.nome ?? "")
                        .font(.system(size: 22, weight: .bold))
                        .lineLimit(1)
                    Image(systemName: "chevron.down")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(Tema.legenda)
                }
                .foregroundStyle(Tema.texto)
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                .contentShape(Rectangle())
            }
            BotaoTecla(tecla: .energia, fundo: Tema.energia)
                .frame(width: 68, height: 48)
        }
    }

    private var navegacao: some View {
        HStack(spacing: 10) {
            BotaoTecla(tecla: .voltar)
            BotaoTecla(tecla: .inicio)
            BotaoTecla(tecla: .menu)
            BotaoTecla(tecla: .fonte)
        }
        .frame(height: 50)
    }

    private var volumeECanal: some View {
        HStack(spacing: 10) {
            Gangorra(titulo: "VOLUME", mais: .volumeMais, menos: .volumeMenos)
            VStack(spacing: 10) {
                BotaoTecla(tecla: .mudo)
                HStack(spacing: 10) {
                    botaoAuxiliar("keyboard", nome: "Digitar na TV") { mostrandoTeclado = true }
                    botaoAuxiliar("circle.grid.3x3.fill", nome: "Números") { mostrandoNumeros = true }
                }
            }
            Gangorra(titulo: "CANAL", mais: .canalMais, menos: .canalMenos)
        }
        .frame(height: 126)
    }

    private var reproducao: some View {
        HStack(spacing: 10) {
            BotaoTecla(tecla: .retroceder, fundo: Tema.teclaFunda)
            BotaoTecla(tecla: .reproduzir, fundo: Tema.teclaFunda)
            BotaoTecla(tecla: .pausar, fundo: Tema.teclaFunda)
            BotaoTecla(tecla: .avancar, fundo: Tema.teclaFunda)
        }
        .frame(height: 46)
    }

    /// As quatro teclas coloridas do controle de TV viram atalhos de aplicativos.
    private var aplicativos: some View {
        HStack(spacing: 10) {
            botaoDeApp(.youtube, fundo: Tema.vermelha, texto: .white)
            botaoDeApp(.netflix, fundo: Tema.verde, texto: .white)
            botaoDeApp(.prime, fundo: Tema.amarela, texto: Tema.corpo)
            botaoDeApp(.disney, fundo: Tema.azul, texto: .white)
        }
        .frame(height: 44)
    }

    private func botaoDeApp(_ app: AppTV, fundo: Color, texto: Color) -> some View {
        Button {
            modelo.abrir(app)
        } label: {
            Text(app.nome)
                .font(.system(size: 15, weight: .semibold).width(.condensed))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .foregroundStyle(texto)
        }
        .buttonStyle(EstiloTecla(fundo: fundo, forma: RoundedRectangle(cornerRadius: 12, style: .continuous)))
        .accessibilityLabel("Abrir \(app.nome)")
    }

    private func botaoAuxiliar(_ simbolo: String, nome: String, acao: @escaping () -> Void) -> some View {
        Button(action: acao) {
            Image(systemName: simbolo).font(.system(size: 18, weight: .semibold))
        }
        .buttonStyle(EstiloTecla(fundo: Tema.teclaFunda))
        .foregroundStyle(Tema.texto)
        .accessibilityLabel(nome)
    }

    @ViewBuilder
    private var aviso: some View {
        if let texto = modelo.aviso {
            Text(texto)
                .font(.system(size: 15, weight: .medium))
                .foregroundStyle(Tema.corpo)
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
                .background(Tema.texto, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .padding(.horizontal, 20)
                .padding(.top, 64)
                .onTapGesture { modelo.avisar(nil) }
                .transition(.opacity)
        }
    }
}

/// Setas em volta do OK, num disco só.
struct Direcional: View {
    var body: some View {
        GeometryReader { espaco in
            let lado = espaco.size.width
            ZStack {
                Circle().fill(Tema.tecla)
                seta(.cima, largura: lado * 0.44, altura: lado * 0.29)
                    .position(x: lado / 2, y: lado * 0.16)
                seta(.baixo, largura: lado * 0.44, altura: lado * 0.29)
                    .position(x: lado / 2, y: lado * 0.84)
                seta(.esquerda, largura: lado * 0.29, altura: lado * 0.44)
                    .position(x: lado * 0.16, y: lado / 2)
                seta(.direita, largura: lado * 0.29, altura: lado * 0.44)
                    .position(x: lado * 0.84, y: lado / 2)
                BotaoOK()
                    .frame(width: lado * 0.38, height: lado * 0.38)
            }
        }
    }

    private func seta(_ tecla: Tecla, largura: CGFloat, altura: CGFloat) -> some View {
        BotaoTecla(tecla: tecla, repete: true)
            .frame(width: largura, height: altura)
    }
}

private struct BotaoOK: View {
    @EnvironmentObject private var modelo: Modelo
    @State private var toques = 0

    var body: some View {
        Button {
            toques += 1
            modelo.apertar(.ok)
        } label: {
            Text("OK")
                .font(.system(size: 22, weight: .bold))
                .foregroundStyle(Tema.corpo)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.texto, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.impact(weight: .medium), trigger: toques)
    }
}

/// Tecla dupla de volume ou canal: mais em cima, menos embaixo.
struct Gangorra: View {
    let titulo: String
    let mais: Tecla
    let menos: Tecla

    var body: some View {
        VStack(spacing: 0) {
            BotaoTecla(tecla: mais, repete: true)
            Text(titulo)
                .font(.system(size: 12, weight: .semibold).width(.condensed))
                .foregroundStyle(Tema.legenda)
                .frame(height: 20)
            BotaoTecla(tecla: menos, repete: true)
        }
        .background(Tema.tecla, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

private struct TelaVazia: View {
    let adicionar: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Qual TV vamos controlar?")
                .font(.system(size: 30, weight: .bold))
            Text("Ligue a TV e deixe o iPhone no mesmo Wi-Fi. O iOS vai pedir acesso à rede local: escolha Permitir.")
                .font(.system(size: 17))
                .foregroundStyle(Tema.legenda)
            Button(action: adicionar) {
                Text("Procurar TVs")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(Tema.corpo)
            }
            .buttonStyle(EstiloTecla(fundo: Tema.texto))
            .frame(height: 54)
            .padding(.top, 10)
        }
        .foregroundStyle(Tema.texto)
        .padding(28)
    }
}
