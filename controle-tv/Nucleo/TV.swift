import Foundation

enum Sistema: String, Codable, CaseIterable, Sendable, Identifiable {
    case samsung, roku, android

    var id: String { rawValue }

    var nome: String {
        switch self {
        case .samsung: return "Samsung"
        case .roku: return "Roku"
        case .android: return "Android / Google TV"
        }
    }
}

struct TV: Identifiable, Codable, Hashable, Sendable {
    /// Identificador que a própria TV informa. Não muda quando o roteador troca o endereço dela.
    var id: String
    var nome: String
    var sistema: Sistema
    var endereco: String
    var mac: String?
    var modelo: String?
}

enum ErroTV: LocalizedError, Equatable {
    case semTV
    case semResposta
    case naoLigou
    case recusado
    case precisaParear
    case codigoErrado
    case rokuBloqueada
    case teclaInexistente
    case appNaoInstalado
    case semCampoDeTexto
    case semWiFi
    case falha(String)

    var errorDescription: String? {
        switch self {
        case .semTV: return "Nenhuma TV nessa posição da lista. Abra o app e adicione a TV."
        case .semResposta: return "A TV não respondeu. Veja se ela está ligada e no mesmo Wi-Fi do iPhone."
        case .naoLigou: return "Mandei o sinal de ligar, mas a TV não respondeu. Este modelo pode não aceitar ligar pelo Wi-Fi."
        case .recusado: return "A TV recusou o pedido. Na Samsung: Configurações > Geral > Gerenciador de dispositivos externos > Gerenciador de conexão de dispositivos, e permita este controle."
        case .precisaParear: return "Falta parear com a TV."
        case .codigoErrado: return "Código incorreto. Confira o código que aparece na TV."
        case .rokuBloqueada: return "A TV está bloqueando o controle. Na Roku: Configurações > Sistema > Configurações avançadas do sistema > Controle por aplicativos móveis > Ativado."
        case .teclaInexistente: return "Esta TV não tem essa tecla."
        case .appNaoInstalado: return "Esse aplicativo não está instalado na TV."
        case .semCampoDeTexto: return "Abra primeiro um campo de busca na TV e tente de novo."
        case .semWiFi: return "O iPhone não está no Wi-Fi."
        case .falha(let motivo): return motivo
        }
    }
}

/// O que cada sistema de TV precisa saber fazer.
protocol ControleRemoto: Sendable {
    func enviar(_ tecla: Tecla) async throws
    func digitar(_ texto: String) async throws
    func abrir(_ app: AppTV) async throws
    func encerrar() async
}
