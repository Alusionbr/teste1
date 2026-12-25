import Foundation

/// O que a TV Samsung conta sobre si mesma em http://TV:8001/api/v2/
struct InfoSamsung: Equatable {
    var id: String
    var nome: String
    var modelo: String?
    var mac: String?
    var exigeToken: Bool
    var telaLigada: Bool

    init?(_ dados: Data) {
        guard let raiz = try? JSONSerialization.jsonObject(with: dados) as? [String: Any],
              let aparelho = raiz["device"] as? [String: Any]
        else { return nil }
        let nomeBruto = (aparelho["name"] as? String) ?? (raiz["name"] as? String) ?? "TV Samsung"
        nome = nomeBruto.replacingOccurrences(of: "[TV] ", with: "")
        modelo = aparelho["modelName"] as? String
        mac = aparelho["wifiMac"] as? String
        id = (aparelho["duid"] as? String) ?? (aparelho["id"] as? String) ?? mac ?? nomeBruto
        exigeToken = "\(aparelho["TokenAuthSupport"] ?? "false")".lowercased() == "true"
        telaLigada = "\(aparelho["PowerState"] ?? "on")".lowercased() == "on"
    }

    static func buscar(_ endereco: String, prazo: TimeInterval = 3) async -> InfoSamsung? {
        guard let resposta = try? await Rede.pedir("http://\(endereco):8001/api/v2/", prazo: prazo) else { return nil }
        return InfoSamsung(resposta.dados)
    }
}

/// TVs Samsung com Tizen (2016 em diante). Comandos por WebSocket.
/// No primeiro uso a TV mostra um pedido de permissão na tela e devolve uma chave (token).
actor ControleSamsung: ControleRemoto {
    private let tv: TV
    private let sessao: URLSession
    private var soquete: URLSessionWebSocketTask?
    private var abrindo: Task<URLSessionWebSocketTask, Error>?
    private var ultimoUso = Date.distantPast

    /// Depois desse tempo parado o iPhone pode ter derrubado a conexão sem avisar.
    private let validade: TimeInterval = 30

    private var chaveDoToken: String { "samsung-\(tv.id)" }

    init(tv: TV) {
        self.tv = tv
        let ajustes = URLSessionConfiguration.ephemeral
        ajustes.allowsCellularAccess = false
        sessao = URLSession(configuration: ajustes, delegate: ConfiancaLocal(endereco: tv.endereco), delegateQueue: nil)
    }

    func enviar(_ tecla: Tecla) async throws {
        do {
            try await mandar(Self.comandoDeTecla(tecla.samsung))
        } catch ErroTV.semResposta where tecla == .energia {
            try await ligar()
        }
    }

    func digitar(_ texto: String) async throws {
        try await mandar([
            "method": "ms.remote.control",
            "params": [
                "Cmd": Data(texto.utf8).base64EncodedString(),
                "DataOfCmd": "base64",
                "TypeOfRemote": "SendInputString",
            ],
        ])
    }

    func abrir(_ app: AppTV) async throws {
        for codigo in app.samsung {
            let (_, status) = try await Rede.pedir("http://\(tv.endereco):8001/api/v2/applications/\(codigo)", metodo: "POST")
            if (200..<300).contains(status) { return }
        }
        throw ErroTV.appNaoInstalado
    }

    func encerrar() async {
        soquete?.cancel(with: .goingAway, reason: nil)
        soquete = nil
        sessao.invalidateAndCancel()
    }

    static func comandoDeTecla(_ codigo: String) -> [String: Any] {
        [
            "method": "ms.remote.control",
            "params": [
                "Cmd": "Click",
                "DataOfCmd": codigo,
                "Option": "false",
                "TypeOfRemote": "SendRemoteKey",
            ],
        ]
    }

    static func enderecoDoSoquete(_ endereco: String, seguro: Bool, token: String?) -> URL? {
        let nome = Data("Controle TV".utf8).base64EncodedString()
        // "+", "/" e "=" do base64 precisam ir codificados no endereço.
        let livres = CharacterSet.alphanumerics
        var texto = seguro ? "wss://\(endereco):8002" : "ws://\(endereco):8001"
        texto += "/api/v2/channels/samsung.remote.control?name="
        texto += nome.addingPercentEncoding(withAllowedCharacters: livres) ?? nome
        if seguro, let token {
            texto += "&token=" + (token.addingPercentEncoding(withAllowedCharacters: livres) ?? token)
        }
        return URL(string: texto)
    }

    // MARK: - Conexão

    private func mandar(_ comando: [String: Any]) async throws {
        let dados = try JSONSerialization.data(withJSONObject: comando)
        let texto = String(decoding: dados, as: UTF8.self)
        do {
            try await conexao().send(.string(texto))
        } catch let erro as ErroTV {
            throw erro
        } catch {
            // A conexão guardada caiu: abre outra e repete uma única vez.
            soquete = nil
            do {
                try await conexao().send(.string(texto))
            } catch let erro as ErroTV {
                throw erro
            } catch {
                soquete = nil
                throw ErroTV.semResposta
            }
        }
        ultimoUso = Date()
    }

    private func conexao() async throws -> URLSessionWebSocketTask {
        if let soquete, Date().timeIntervalSince(ultimoUso) < validade { return soquete }
        if let abrindo { return try await abrindo.value }
        soquete?.cancel(with: .goingAway, reason: nil)
        soquete = nil
        let tarefa = Task { try await self.abrirSoquete() }
        abrindo = tarefa
        defer { abrindo = nil }
        let novo = try await tarefa.value
        soquete = novo
        ultimoUso = Date()
        vigiar(novo)
        return novo
    }

    private func abrirSoquete() async throws -> URLSessionWebSocketTask {
        guard let info = await InfoSamsung.buscar(tv.endereco) else { throw ErroTV.semResposta }
        let token = Cofre.lerTexto(chaveDoToken)
        guard let url = Self.enderecoDoSoquete(tv.endereco, seguro: info.exigeToken, token: token) else {
            throw ErroTV.falha("Endereço da TV inválido.")
        }
        let novo = sessao.webSocketTask(with: url)
        novo.resume()

        // Sem token a TV está esperando alguém aceitar o pedido na tela, por isso o prazo maior.
        let prazo: UInt64 = token == nil ? 45 : 8
        let vigia = Task {
            try await Task.sleep(nanoseconds: prazo * 1_000_000_000)
            novo.cancel(with: .goingAway, reason: nil)
        }
        defer { vigia.cancel() }

        while true {
            let mensagem: URLSessionWebSocketTask.Message
            do {
                mensagem = try await novo.receive()
            } catch {
                throw ErroTV.semResposta
            }
            switch Self.interpretar(mensagem) {
            case .conectado(let recebido):
                if let recebido { Cofre.gravar(Data(recebido.utf8), em: chaveDoToken) }
                return novo
            case .recusado:
                Cofre.apagar(chaveDoToken)
                novo.cancel(with: .goingAway, reason: nil)
                throw ErroTV.recusado
            case .outro:
                continue
            }
        }
    }

    /// Continua lendo só para perceber quando a TV fecha a conexão.
    private func vigiar(_ alvo: URLSessionWebSocketTask) {
        Task { [weak self] in
            while (try? await alvo.receive()) != nil {}
            await self?.caiu(alvo)
        }
    }

    private func caiu(_ alvo: URLSessionWebSocketTask) {
        if soquete === alvo { soquete = nil }
    }

    enum Evento: Equatable {
        case conectado(token: String?)
        case recusado
        case outro
    }

    static func interpretar(_ mensagem: URLSessionWebSocketTask.Message) -> Evento {
        let dados: Data
        switch mensagem {
        case .string(let texto): dados = Data(texto.utf8)
        case .data(let bruto): dados = bruto
        @unknown default: return .outro
        }
        guard let raiz = try? JSONSerialization.jsonObject(with: dados) as? [String: Any],
              let evento = raiz["event"] as? String
        else { return .outro }
        switch evento {
        case "ms.channel.connect":
            let corpo = raiz["data"] as? [String: Any]
            return .conectado(token: corpo?["token"].map { "\($0)" })
        case "ms.channel.unauthorized", "ms.channel.timeOut":
            return .recusado
        default:
            return .outro
        }
    }

    private func ligar() async throws {
        guard let mac = tv.mac else { throw ErroTV.semResposta }
        Rede.acordar(mac: mac, endereco: tv.endereco)
        for _ in 0..<4 {
            try await Task.sleep(nanoseconds: 1_500_000_000)
            guard let info = await InfoSamsung.buscar(tv.endereco, prazo: 1.5) else { continue }
            if !info.telaLigada { try await mandar(Self.comandoDeTecla(Tecla.energia.samsung)) }
            return
        }
        throw ErroTV.naoLigou
    }
}
