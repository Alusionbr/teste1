import SwiftUI

/// Cores do controle: corpo azul-ardósia, teclas de borracha e as quatro teclas coloridas dos controles de TV.
enum Tema {
    static let corpo = cor(0x202836)
    static let tecla = cor(0x323D50)
    static let teclaFunda = cor(0x283244)
    static let texto = cor(0xF1F4F9)
    static let legenda = cor(0xA9B4C6)
    static let energia = cor(0xD9483B)

    static let vermelha = cor(0xB93A33)
    static let verde = cor(0x2B7350)
    static let amarela = cor(0xE0B040)
    static let azul = cor(0x2F64AE)

    private static func cor(_ hex: UInt32) -> Color {
        Color(
            red: Double(hex >> 16 & 0xFF) / 255,
            green: Double(hex >> 8 & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

extension Tecla {
    var simbolo: String {
        switch self {
        case .energia: return "power"
        case .cima: return "chevron.up"
        case .baixo: return "chevron.down"
        case .esquerda: return "chevron.left"
        case .direita: return "chevron.right"
        case .ok: return "circle"
        case .voltar: return "arrow.uturn.backward"
        case .inicio: return "house.fill"
        case .menu: return "line.3.horizontal"
        case .fonte: return "rectangle.connected.to.line.below"
        case .volumeMais, .canalMais: return "plus"
        case .volumeMenos, .canalMenos: return "minus"
        case .mudo: return "speaker.slash.fill"
        case .reproduzir: return "play.fill"
        case .pausar: return "pause.fill"
        case .retroceder: return "backward.fill"
        case .avancar: return "forward.fill"
        default: return "number"
        }
    }

    /// Nome lido pelo VoiceOver.
    var nome: String {
        if let digito { return "\(digito)" }
        switch self {
        case .energia: return "Ligar ou desligar"
        case .cima: return "Para cima"
        case .baixo: return "Para baixo"
        case .esquerda: return "Para a esquerda"
        case .direita: return "Para a direita"
        case .ok: return "OK"
        case .voltar: return "Voltar"
        case .inicio: return "Início"
        case .menu: return "Menu"
        case .fonte: return "Fonte"
        case .volumeMais: return "Aumentar volume"
        case .volumeMenos: return "Diminuir volume"
        case .mudo: return "Mudo"
        case .canalMais: return "Próximo canal"
        case .canalMenos: return "Canal anterior"
        case .reproduzir: return "Reproduzir"
        case .pausar: return "Pausar"
        case .retroceder: return "Retroceder"
        case .avancar: return "Avançar"
        default: return rawValue
        }
    }
}
