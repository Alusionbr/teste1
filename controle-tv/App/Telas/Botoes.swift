import SwiftUI

/// Tecla de borracha: afunda um pouco quando apertada.
struct EstiloTecla: ButtonStyle {
    var fundo: Color = Tema.tecla
    var forma = RoundedRectangle(cornerRadius: 18, style: .continuous)

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(fundo, in: forma)
            .overlay(forma.fill(.black.opacity(configuration.isPressed ? 0.22 : 0)))
            .contentShape(forma)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.08), value: configuration.isPressed)
    }
}

/// Botão de uma tecla do controle, apagado quando a TV não tem essa tecla.
struct BotaoTecla: View {
    @EnvironmentObject private var modelo: Modelo
    let tecla: Tecla
    var fundo: Color = Tema.tecla
    /// Volume e canal continuam mudando enquanto o dedo segura.
    var repete = false

    @State private var toques = 0

    private var ativa: Bool {
        modelo.tv.map { tecla.funciona(em: $0.sistema) } ?? false
    }

    var body: some View {
        Button {
            toques += 1
            modelo.apertar(tecla)
        } label: {
            if let digito = tecla.digito {
                Text("\(digito)").font(.system(size: 24, weight: .medium))
            } else {
                Image(systemName: tecla.simbolo).font(.system(size: 20, weight: .semibold))
            }
        }
        .buttonStyle(EstiloTecla(fundo: fundo))
        .buttonRepeatBehavior(repete ? .enabled : .disabled)
        .sensoryFeedback(.impact(weight: .light), trigger: toques)
        .foregroundStyle(Tema.texto)
        .disabled(!ativa)
        .opacity(ativa ? 1 : 0.35)
        .accessibilityLabel(tecla.nome)
    }
}
