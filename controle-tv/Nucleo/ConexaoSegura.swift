import Foundation
import Network
import Security

/// Conexão TLS com o Android TV. Cada mensagem vem com o tamanho na frente (varint).
final class ConexaoSegura: @unchecked Sendable {
    /// Guarda o certificado que a TV apresentou durante a abertura.
    private final class Caixa: @unchecked Sendable {
        var certificado: SecCertificate?
    }

    // Tudo abaixo só é tocado dentro de `fila`.
    private let fila: DispatchQueue
    private let conexao: NWConnection
    private let caixa: Caixa
    private var recebido: [UInt8] = []
    private var prontas: [[UInt8]] = []
    private var abertura: CheckedContinuation<Void, Error>?
    private var espera: (senha: UUID, continuacao: CheckedContinuation<[UInt8], Error>)?
    private var fim: ErroTV?

    init(endereco: String, porta: UInt16, identidade: SecIdentity) throws {
        guard let destino = NWEndpoint.Port(rawValue: porta), let local = sec_identity_create(identidade) else {
            throw ErroTV.falha("Não consegui preparar a conexão com a TV.")
        }
        let fila = DispatchQueue(label: "conexao-android")
        let caixa = Caixa()
        let tls = NWProtocolTLS.Options()
        sec_protocol_options_set_local_identity(tls.securityProtocolOptions, local)
        // A TV usa um certificado próprio, sem autoridade. Quem garante a TV certa é o código do pareamento.
        sec_protocol_options_set_verify_block(tls.securityProtocolOptions, { _, confianca, concluir in
            let cadeia = SecTrustCopyCertificateChain(sec_trust_copy_ref(confianca).takeRetainedValue()) as? [SecCertificate]
            caixa.certificado = cadeia?.first
            concluir(true)
        }, fila)
        let tcp = NWProtocolTCP.Options()
        tcp.noDelay = true
        tcp.connectionTimeout = 5
        self.fila = fila
        self.caixa = caixa
        conexao = NWConnection(
            host: NWEndpoint.Host(endereco), port: destino, using: NWParameters(tls: tls, tcp: tcp)
        )
    }

    var certificadoDaTV: SecCertificate? { fila.sync { caixa.certificado } }

    var viva: Bool { fila.sync { fim == nil } }

    func abrir(prazo: TimeInterval = 7) async throws {
        try await withCheckedThrowingContinuation { (continuacao: CheckedContinuation<Void, Error>) in
            fila.async {
                self.abertura = continuacao
                self.conexao.stateUpdateHandler = { [weak self] in self?.mudou($0) }
                self.conexao.start(queue: self.fila)
                self.fila.asyncAfter(deadline: .now() + prazo) { [weak self] in
                    guard let self, self.abertura != nil else { return }
                    self.encerrar(com: .semResposta)
                }
            }
        }
    }

    func enviar(_ mensagem: [UInt8]) async throws {
        let pacote = Data(EscritorProto.varint(UInt64(mensagem.count)) + mensagem)
        try await withCheckedThrowingContinuation { (continuacao: CheckedContinuation<Void, Error>) in
            conexao.send(content: pacote, completion: .contentProcessed { erro in
                if erro == nil { continuacao.resume() } else { continuacao.resume(throwing: ErroTV.semResposta) }
            })
        }
    }

    /// Próxima mensagem da TV. Só pode haver um leitor por vez.
    func proxima(prazo: TimeInterval) async throws -> [UInt8] {
        try await withCheckedThrowingContinuation { (continuacao: CheckedContinuation<[UInt8], Error>) in
            fila.async {
                if !self.prontas.isEmpty {
                    continuacao.resume(returning: self.prontas.removeFirst())
                    return
                }
                if let fim = self.fim {
                    continuacao.resume(throwing: fim)
                    return
                }
                let senha = UUID()
                self.espera = (senha, continuacao)
                self.fila.asyncAfter(deadline: .now() + prazo) { [weak self] in
                    guard let self, self.espera?.senha == senha else { return }
                    self.encerrar(com: .semResposta)
                }
            }
        }
    }

    func fechar() {
        fila.async { self.encerrar(com: .semResposta) }
    }

    // MARK: - Dentro da fila

    private func mudou(_ estado: NWConnection.State) {
        switch estado {
        case .ready:
            abertura?.resume()
            abertura = nil
            ler()
        case .failed(let erro), .waiting(let erro):
            if case .tls = erro {
                encerrar(com: .precisaParear)
            } else {
                encerrar(com: .semResposta)
            }
        case .cancelled:
            encerrar(com: .semResposta)
        default:
            break
        }
    }

    private func ler() {
        conexao.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] dados, _, acabou, erro in
            guard let self else { return }
            if let dados { self.guardar(dados) }
            if let erro {
                if case .tls = erro { self.encerrar(com: .precisaParear) } else { self.encerrar(com: .semResposta) }
            } else if acabou {
                self.encerrar(com: .semResposta)
            } else if self.fim == nil {
                self.ler()
            }
        }
    }

    private func guardar(_ dados: Data) {
        recebido += dados
        while let (tamanho, inicio) = LeitorProto.varint(recebido, em: 0) {
            guard tamanho < 1_000_000 else { return encerrar(com: .semResposta) }
            let final = inicio + Int(tamanho)
            guard recebido.count >= final else { return }
            let mensagem = Array(recebido[inicio..<final])
            recebido.removeFirst(final)
            if let espera {
                self.espera = nil
                espera.continuacao.resume(returning: mensagem)
            } else {
                prontas.append(mensagem)
            }
        }
    }

    private func encerrar(com motivo: ErroTV) {
        guard fim == nil else { return }
        fim = motivo
        abertura?.resume(throwing: motivo)
        abertura = nil
        espera?.continuacao.resume(throwing: motivo)
        espera = nil
        conexao.cancel()
    }
}
