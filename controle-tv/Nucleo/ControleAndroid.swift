import CryptoKit
import Foundation
import Security

/// Mensagens do controle remoto do Android TV (porta 6466).
enum MensagemAndroid {
    /// Recursos que o app pede: ping, teclas, texto, energia, volume e abrir aplicativos.
    static let recursos = 1 | 2 | 4 | 32 | 64 | 512

    static func configurar(_ recursos: Int) -> [UInt8] {
        var saida = EscritorProto()
        saida.mensagem(1) { corpo in
            corpo.inteiro(1, recursos)
            corpo.mensagem(2) { aparelho in
                aparelho.inteiro(3, 1)
                aparelho.texto(4, "1")
                aparelho.texto(5, "atvremote")
                aparelho.texto(6, "1.0.0")
            }
        }
        return saida.bytes
    }

    static func ativar(_ recursos: Int) -> [UInt8] {
        var saida = EscritorProto()
        saida.mensagem(2) { $0.inteiro(1, recursos) }
        return saida.bytes
    }

    static func responderPing(_ valor: Int) -> [UInt8] {
        var saida = EscritorProto()
        saida.mensagem(9) { $0.inteiro(1, valor) }
        return saida.bytes
    }

    static func tecla(_ codigo: Int) -> [UInt8] {
        var saida = EscritorProto()
        saida.mensagem(10) { corpo in
            corpo.inteiro(1, codigo)
            corpo.inteiro(2, 3) // toque curto
        }
        return saida.bytes
    }

    static func texto(_ texto: String, contador: Int, campo: Int) -> [UInt8] {
        let tamanho = texto.unicodeScalars.count
        var saida = EscritorProto()
        saida.mensagem(21) { lote in
            lote.inteiro(1, contador)
            lote.inteiro(2, campo)
            lote.mensagem(3) { edicao in
                edicao.inteiro(1, 1)
                edicao.mensagem(2) { alvo in
                    alvo.inteiro(1, tamanho)
                    alvo.inteiro(2, tamanho)
                    alvo.texto(3, texto)
                }
            }
        }
        return saida.bytes
    }

    static func abrir(_ link: String) -> [UInt8] {
        var saida = EscritorProto()
        saida.mensagem(90) { $0.texto(1, link) }
        return saida.bytes
    }
}

/// TVs com Android TV ou Google TV (outras Philco, TCL, Sony, Philips...).
/// Antes do primeiro uso é preciso parear: ver `PareamentoAndroid`.
actor ControleAndroid: ControleRemoto {
    private let tv: TV
    private var ligacao: ConexaoSegura?
    private var abrindo: Task<ConexaoSegura, Error>?
    private var recursos = MensagemAndroid.recursos
    private var contador = 0
    private var campo = 0
    private var campoAberto = false

    init(tv: TV) {
        self.tv = tv
    }

    func enviar(_ tecla: Tecla) async throws {
        try await mandar(MensagemAndroid.tecla(tecla.android))
    }

    func digitar(_ texto: String) async throws {
        _ = try await conexao()
        guard campoAberto else { throw ErroTV.semCampoDeTexto }
        try await mandar(MensagemAndroid.texto(texto, contador: contador, campo: campo))
    }

    func abrir(_ app: AppTV) async throws {
        try await mandar(MensagemAndroid.abrir(app.android))
    }

    func encerrar() async {
        ligacao?.fechar()
        ligacao = nil
    }

    private func mandar(_ mensagem: [UInt8]) async throws {
        do {
            try await conexao().enviar(mensagem)
        } catch ErroTV.semResposta where ligacao != nil {
            // A conexão guardada caiu: abre outra e repete uma única vez.
            ligacao?.fechar()
            ligacao = nil
            try await conexao().enviar(mensagem)
        }
    }

    private func conexao() async throws -> ConexaoSegura {
        if let ligacao, ligacao.viva { return ligacao }
        if let abrindo { return try await abrindo.value }
        ligacao = nil
        let tarefa = Task { try await self.conectar() }
        abrindo = tarefa
        defer { abrindo = nil }
        let nova = try await tarefa.value
        ligacao = nova
        Task { await self.acompanhar(nova) }
        return nova
    }

    private func conectar() async throws -> ConexaoSegura {
        let identidade = try Certificado.identidade().identidade
        let nova = try ConexaoSegura(endereco: tv.endereco, porta: 6466, identidade: identidade)
        try await nova.abrir()
        recursos = MensagemAndroid.recursos
        campoAberto = false
        do {
            // A TV se apresenta, troca a lista de recursos e avisa quando está pronta.
            while try await !tratar(nova.proxima(prazo: 8), em: nova) {}
        } catch {
            nova.fechar()
            // Quando não conhece o iPhone, a TV aceita a conexão e desliga em seguida.
            throw ErroTV.precisaParear
        }
        return nova
    }

    /// A TV pergunta a cada 5 segundos se o controle continua aí. Sem resposta, ela desliga.
    private func acompanhar(_ alvo: ConexaoSegura) async {
        while let mensagem = try? await alvo.proxima(prazo: 20) {
            _ = try? await tratar(mensagem, em: alvo)
        }
        alvo.fechar()
    }

    /// Devolve `true` quando a TV avisa que está pronta para receber teclas.
    private func tratar(_ bytes: [UInt8], em alvo: ConexaoSegura) async throws -> Bool {
        guard let mensagem = LeitorProto(bytes) else { return false }
        if let configuracao = mensagem.mensagem(1) {
            recursos &= configuracao.inteiro(1) ?? 0
            try await alvo.enviar(MensagemAndroid.configurar(recursos))
        } else if mensagem.tem(2) {
            try await alvo.enviar(MensagemAndroid.ativar(recursos))
        } else if let ping = mensagem.mensagem(8) {
            try await alvo.enviar(MensagemAndroid.responderPing(ping.inteiro(1) ?? 0))
        } else if let foco = mensagem.mensagem(20) {
            contador = foco.mensagem(1)?.inteiro(1) ?? contador
            if let texto = foco.mensagem(2) {
                campo = texto.inteiro(1) ?? campo
                campoAberto = true
            }
        } else if let pedido = mensagem.mensagem(22) {
            campo = pedido.mensagem(2)?.inteiro(1) ?? campo
            campoAberto = true
        } else if let edicao = mensagem.mensagem(21) {
            if contador == 0 { contador = edicao.inteiro(1) ?? 0 }
            if campo == 0 { campo = edicao.inteiro(2) ?? 0 }
        } else if mensagem.tem(40) {
            return true
        }
        return false
    }
}

/// Pareamento com o Android TV (porta 6467): a TV mostra um código de 6 caracteres e o app confirma.
actor PareamentoAndroid {
    private let endereco: String
    private var ligacao: ConexaoSegura?
    private var meuCertificado: SecCertificate?

    init(endereco: String) {
        self.endereco = endereco
    }

    /// Faz o código aparecer na tela da TV.
    func iniciar() async throws {
        ligacao?.fechar()
        let (identidade, certificado) = try Certificado.identidade()
        meuCertificado = certificado
        let nova = try ConexaoSegura(endereco: endereco, porta: 6467, identidade: identidade)
        try await nova.abrir()
        ligacao = nova

        try await nova.enviar(Self.pedido())
        while true {
            let resposta = try await receber(de: nova)
            if resposta.tem(11) {
                try await nova.enviar(Self.opcoes())
            } else if resposta.tem(20) {
                try await nova.enviar(Self.configuracao())
            } else if resposta.tem(31) {
                return
            }
        }
    }

    func confirmar(_ codigo: String) async throws {
        guard let ligacao, ligacao.viva,
              let meu = meuCertificado.flatMap({ ChaveRSA($0) }),
              let daTV = ligacao.certificadoDaTV.flatMap({ ChaveRSA($0) })
        else { throw ErroTV.falha("O pareamento expirou. Peça um novo código.") }
        guard let segredo = Self.segredo(codigo: codigo, meu: meu, daTV: daTV) else { throw ErroTV.codigoErrado }
        try await ligacao.enviar(Self.confirmacao(segredo))
        while try await !receber(de: ligacao).tem(41) {}
        cancelar()
    }

    func cancelar() {
        ligacao?.fechar()
        ligacao = nil
    }

    private func receber(de alvo: ConexaoSegura) async throws -> LeitorProto {
        guard let resposta = LeitorProto(try await alvo.proxima(prazo: 10)) else { throw ErroTV.semResposta }
        let status = resposta.inteiro(2) ?? 0
        guard status == 200 else {
            throw status == 402 ? ErroTV.codigoErrado : ErroTV.falha("A TV recusou o pareamento (erro \(status)).")
        }
        return resposta
    }

    // MARK: - Mensagens

    private static func envelope(_ campo: Int, _ montar: (inout EscritorProto) -> Void) -> [UInt8] {
        var saida = EscritorProto()
        saida.inteiro(1, 2)
        saida.inteiro(2, 200)
        saida.mensagem(campo, montar)
        return saida.bytes
    }

    static func pedido() -> [UInt8] {
        envelope(10) { corpo in
            corpo.texto(1, "atvremote")
            corpo.texto(2, "Controle TV")
        }
    }

    /// Código hexadecimal (3) de 6 caracteres, digitado neste lado (1).
    static func opcoes() -> [UInt8] {
        envelope(20) { corpo in
            corpo.mensagem(1) { formato in
                formato.inteiro(1, 3)
                formato.inteiro(2, 6)
            }
            corpo.inteiro(3, 1)
        }
    }

    static func configuracao() -> [UInt8] {
        envelope(30) { corpo in
            corpo.mensagem(1) { formato in
                formato.inteiro(1, 3)
                formato.inteiro(2, 6)
            }
            corpo.inteiro(2, 1)
        }
    }

    static func confirmacao(_ segredo: [UInt8]) -> [UInt8] {
        envelope(40) { $0.conteudo(1, segredo) }
    }

    /// O primeiro par do código confere o resultado; os outros dois entram na conta.
    static func segredo(codigo: String, meu: ChaveRSA, daTV: ChaveRSA) -> [UInt8]? {
        let letras = Array(codigo.trimmingCharacters(in: .whitespaces))
        guard letras.count == 6 else { return nil }
        let pares = stride(from: 0, to: 6, by: 2).compactMap { UInt8(String(letras[$0...($0 + 1)]), radix: 16) }
        guard pares.count == 3 else { return nil }
        var conta = SHA256()
        conta.update(data: meu.modulo)
        conta.update(data: meu.expoente)
        conta.update(data: daTV.modulo)
        conta.update(data: daTV.expoente)
        conta.update(data: Array(pares[1...]))
        let resultado = Array(conta.finalize())
        return resultado[0] == pares[0] ? resultado : nil
    }
}
