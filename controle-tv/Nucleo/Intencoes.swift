import AppIntents

/// Qual TV da lista do app o widget comanda.
enum PosicaoTV: String, AppEnum {
    case primeira, segunda, terceira

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "TV"
    static var caseDisplayRepresentations: [PosicaoTV: DisplayRepresentation] = [
        .primeira: "1ª TV da lista",
        .segunda: "2ª TV da lista",
        .terceira: "3ª TV da lista",
    ]

    var indice: Int {
        switch self {
        case .primeira: return 0
        case .segunda: return 1
        case .terceira: return 2
        }
    }
}

/// Toque num botão do widget.
///
/// `AudioPlaybackIntent` faz o iOS executar o comando no processo do app (em segundo plano),
/// e não no do widget. Assim o widget usa as TVs, as chaves e a permissão de rede do app,
/// sem precisar de App Group, que costuma falhar em instalação com conta gratuita.
public struct TeclaIntent: AudioPlaybackIntent {
    public static var title: LocalizedStringResource = "Apertar tecla"
    public static var isDiscoverable = false
    public static var openAppWhenRun = false

    @Parameter(title: "Tecla")
    var tecla: String

    @Parameter(title: "TV")
    var posicao: Int

    public init() {}

    init(_ tecla: Tecla, _ posicao: PosicaoTV) {
        self.tecla = tecla.rawValue
        self.posicao = posicao.indice
    }

    public func perform() async throws -> some IntentResult {
        do {
            let tvs = Acervo.tvs
            guard let tecla = Tecla(rawValue: tecla), tvs.indices.contains(posicao) else { throw ErroTV.semTV }
            try await Central.unica.enviar(tecla, para: tvs[posicao])
            Acervo.erroDoWidget = nil
        } catch {
            Acervo.erroDoWidget = error.localizedDescription
        }
        return .result()
    }
}
