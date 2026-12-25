import Foundation

/// Todas as teclas do controle. Cada sistema de TV tem um código próprio para cada uma.
/// Quando o sistema não tem a tecla, o código é `nil` e o botão aparece apagado.
enum Tecla: String, Codable, CaseIterable, Sendable {
    case energia
    case cima, baixo, esquerda, direita, ok
    case voltar, inicio, menu, fonte
    case volumeMais, volumeMenos, mudo
    case canalMais, canalMenos
    case reproduzir, pausar, retroceder, avancar
    case n0, n1, n2, n3, n4, n5, n6, n7, n8, n9

    static let numeros: [Tecla] = [.n1, .n2, .n3, .n4, .n5, .n6, .n7, .n8, .n9, .n0]

    var digito: Int? {
        guard rawValue.count == 2, rawValue.hasPrefix("n") else { return nil }
        return Int(rawValue.dropFirst())
    }

    var samsung: String {
        if let digito { return "KEY_\(digito)" }
        switch self {
        case .energia: return "KEY_POWER"
        case .cima: return "KEY_UP"
        case .baixo: return "KEY_DOWN"
        case .esquerda: return "KEY_LEFT"
        case .direita: return "KEY_RIGHT"
        case .ok: return "KEY_ENTER"
        case .voltar: return "KEY_RETURN"
        case .inicio: return "KEY_HOME"
        case .menu: return "KEY_MENU"
        case .fonte: return "KEY_SOURCE"
        case .volumeMais: return "KEY_VOLUP"
        case .volumeMenos: return "KEY_VOLDOWN"
        case .mudo: return "KEY_MUTE"
        case .canalMais: return "KEY_CHUP"
        case .canalMenos: return "KEY_CHDOWN"
        case .reproduzir: return "KEY_PLAY"
        case .pausar: return "KEY_PAUSE"
        case .retroceder: return "KEY_REWIND"
        case .avancar: return "KEY_FF"
        default: return ""
        }
    }

    /// A tecla de energia da Roku não está aqui: ela depende do estado da TV (ver ControleRoku).
    var roku: String? {
        switch self {
        case .cima: return "Up"
        case .baixo: return "Down"
        case .esquerda: return "Left"
        case .direita: return "Right"
        case .ok: return "Select"
        case .voltar: return "Back"
        case .inicio: return "Home"
        case .menu: return "Info"
        case .volumeMais: return "VolumeUp"
        case .volumeMenos: return "VolumeDown"
        case .mudo: return "VolumeMute"
        case .canalMais: return "ChannelUp"
        case .canalMenos: return "ChannelDown"
        case .reproduzir, .pausar: return "Play" // na Roku a mesma tecla alterna
        case .retroceder: return "Rev"
        case .avancar: return "Fwd"
        default: return nil
        }
    }

    var android: Int {
        if let digito { return 7 + digito }
        switch self {
        case .energia: return 26
        case .cima: return 19
        case .baixo: return 20
        case .esquerda: return 21
        case .direita: return 22
        case .ok: return 23
        case .voltar: return 4
        case .inicio: return 3
        case .menu: return 82
        case .fonte: return 178
        case .volumeMais: return 24
        case .volumeMenos: return 25
        case .mudo: return 164
        case .canalMais: return 166
        case .canalMenos: return 167
        case .reproduzir: return 126
        case .pausar: return 127
        case .retroceder: return 89
        case .avancar: return 90
        default: return 0
        }
    }

    func funciona(em sistema: Sistema) -> Bool {
        switch sistema {
        case .samsung, .android: return true
        case .roku: return self == .energia || roku != nil
        }
    }
}

/// Aplicativos com botão direto no controle.
enum AppTV: String, CaseIterable, Sendable {
    case youtube, netflix, prime, disney

    var nome: String {
        switch self {
        case .youtube: return "YouTube"
        case .netflix: return "Netflix"
        case .prime: return "Prime"
        case .disney: return "Disney+"
        }
    }

    /// Alguns aplicativos têm mais de um código, conforme o ano da TV: tenta na ordem.
    var samsung: [String] {
        switch self {
        case .youtube: return ["111299001912"]
        case .netflix: return ["3201907018807", "11101200001"]
        case .prime: return ["3201910019365", "3201512006785"]
        case .disney: return ["3201901017640"]
        }
    }

    var roku: String {
        switch self {
        case .youtube: return "837"
        case .netflix: return "12"
        case .prime: return "13"
        case .disney: return "291097"
        }
    }

    var android: String {
        switch self {
        case .youtube: return "https://www.youtube.com"
        case .netflix: return "https://www.netflix.com/title"
        case .prime: return "https://app.primevideo.com"
        case .disney: return "https://www.disneyplus.com"
        }
    }
}
