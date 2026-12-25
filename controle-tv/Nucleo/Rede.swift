import Foundation
import Network

/// Aceita o certificado que a própria TV gera, mas só para o endereço dela.
final class ConfiancaLocal: NSObject, URLSessionDelegate {
    private let endereco: String

    init(endereco: String) {
        self.endereco = endereco
    }

    func urlSession(
        _ session: URLSession,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        let espaco = challenge.protectionSpace
        guard espaco.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              espaco.host == endereco,
              let confianca = espaco.serverTrust
        else {
            completionHandler(.performDefaultHandling, nil)
            return
        }
        completionHandler(.useCredential, URLCredential(trust: confianca))
    }
}

/// Garante que só a primeira resposta vale. Usada sempre dentro da mesma fila.
private final class RespostaUnica: @unchecked Sendable {
    private var usada = false

    func primeira() -> Bool {
        defer { usada = true }
        return !usada
    }
}

enum Rede {
    private static let sessao: URLSession = {
        let ajustes = URLSessionConfiguration.ephemeral
        ajustes.timeoutIntervalForRequest = 4
        ajustes.waitsForConnectivity = false
        ajustes.allowsCellularAccess = false
        return URLSession(configuration: ajustes)
    }()

    static func pedir(_ endereco: String, metodo: String = "GET", prazo: TimeInterval = 4) async throws -> (dados: Data, status: Int) {
        guard let url = URL(string: endereco) else { throw ErroTV.falha("Endereço inválido: \(endereco)") }
        var pedido = URLRequest(url: url, timeoutInterval: prazo)
        pedido.httpMethod = metodo
        do {
            let (dados, resposta) = try await sessao.data(for: pedido)
            return (dados, (resposta as? HTTPURLResponse)?.statusCode ?? 0)
        } catch {
            throw ErroTV.semResposta
        }
    }

    /// Testa se uma porta está aberta, sem mandar nada.
    static func portaAberta(_ endereco: String, _ porta: UInt16, prazo: TimeInterval) async -> Bool {
        guard let destino = NWEndpoint.Port(rawValue: porta) else { return false }
        let conexao = NWConnection(host: NWEndpoint.Host(endereco), port: destino, using: .tcp)
        let fila = DispatchQueue(label: "porta")
        return await withCheckedContinuation { continuacao in
            let resposta = RespostaUnica()
            let concluir: @Sendable (Bool) -> Void = { aberta in
                guard resposta.primeira() else { return }
                conexao.cancel()
                continuacao.resume(returning: aberta)
            }
            conexao.stateUpdateHandler = { estado in
                switch estado {
                case .ready: concluir(true)
                case .failed, .cancelled: concluir(false)
                default: break
                }
            }
            conexao.start(queue: fila)
            fila.asyncAfter(deadline: .now() + prazo) { concluir(false) }
        }
    }

    /// Endereço do iPhone no Wi-Fi (interface en0).
    static func enderecoDoIPhone() -> String? {
        var lista: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&lista) == 0 else { return nil }
        defer { freeifaddrs(lista) }
        var atual = lista
        while let item = atual {
            defer { atual = item.pointee.ifa_next }
            guard let ponteiro = item.pointee.ifa_addr,
                  ponteiro.pointee.sa_family == UInt8(AF_INET),
                  String(cString: item.pointee.ifa_name) == "en0"
            else { continue }
            var texto = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            if getnameinfo(ponteiro, socklen_t(ponteiro.pointee.sa_len), &texto, socklen_t(texto.count), nil, 0, NI_NUMERICHOST) == 0 {
                return String(cString: texto)
            }
        }
        return nil
    }

    /// Pacote que acorda a TV pelo Wi-Fi. Vai direto ao endereço dela: mandar para a rede
    /// inteira exigiria uma autorização especial da Apple.
    static func acordar(mac: String, endereco: String) {
        guard let pacote = pacoteDeAcordar(mac: mac), let porta = NWEndpoint.Port(rawValue: 9) else { return }
        let conexao = NWConnection(host: NWEndpoint.Host(endereco), port: porta, using: .udp)
        conexao.start(queue: .global())
        for _ in 0..<3 {
            conexao.send(content: pacote, completion: .contentProcessed { _ in })
        }
        DispatchQueue.global().asyncAfter(deadline: .now() + 2) { conexao.cancel() }
    }

    static func pacoteDeAcordar(mac: String) -> Data? {
        let partes = mac.split(whereSeparator: { $0 == ":" || $0 == "-" }).compactMap { UInt8($0, radix: 16) }
        guard partes.count == 6 else { return nil }
        var pacote = Data(repeating: 0xFF, count: 6)
        for _ in 0..<16 { pacote.append(contentsOf: partes) }
        return pacote
    }
}

enum XMLSimples {
    /// Lê o texto da primeira ocorrência de uma marca. Basta para as respostas curtas das TVs.
    static func valor(_ marca: String, em texto: String) -> String? {
        guard let inicio = texto.range(of: "<\(marca)>"),
              let fim = texto.range(of: "</\(marca)>", range: inicio.upperBound..<texto.endIndex)
        else { return nil }
        let bruto = String(texto[inicio.upperBound..<fim.lowerBound])
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&apos;", with: "'")
            .replacingOccurrences(of: "&#39;", with: "'")
            .replacingOccurrences(of: "&amp;", with: "&")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return bruto.isEmpty ? nil : bruto
    }
}
