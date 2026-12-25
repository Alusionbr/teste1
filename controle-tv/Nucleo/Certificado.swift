import Foundation
import Security

/// Montagem de dados no formato DER, usado em certificados.
enum DER {
    static func bloco(_ marca: UInt8, _ conteudo: [UInt8]) -> [UInt8] {
        [marca] + tamanho(conteudo.count) + conteudo
    }

    static func sequencia(_ partes: [UInt8]...) -> [UInt8] {
        bloco(0x30, partes.flatMap { $0 })
    }

    static func inteiro(_ valor: [UInt8]) -> [UInt8] {
        var limpo = Array(valor.drop(while: { $0 == 0 }))
        if limpo.isEmpty { limpo = [0] }
        if limpo[0] & 0x80 != 0 { limpo.insert(0, at: 0) }
        return bloco(0x02, limpo)
    }

    private static func tamanho(_ quantidade: Int) -> [UInt8] {
        if quantidade < 0x80 { return [UInt8(quantidade)] }
        var bytes: [UInt8] = []
        var resto = quantidade
        while resto > 0 {
            bytes.insert(UInt8(resto & 0xFF), at: 0)
            resto >>= 8
        }
        return [0x80 | UInt8(bytes.count)] + bytes
    }

    /// Lê um bloco e devolve o conteúdo e a posição seguinte.
    static func ler(_ bytes: [UInt8], em inicio: Int, marca: UInt8) -> (conteudo: [UInt8], proxima: Int)? {
        guard inicio + 1 < bytes.count, bytes[inicio] == marca else { return nil }
        var posicao = inicio + 1
        var quantidade = Int(bytes[posicao])
        posicao += 1
        if quantidade & 0x80 != 0 {
            let casas = quantidade & 0x7F
            guard casas > 0, casas <= 4, posicao + casas <= bytes.count else { return nil }
            quantidade = bytes[posicao..<(posicao + casas)].reduce(0) { $0 << 8 | Int($1) }
            posicao += casas
        }
        guard posicao + quantidade <= bytes.count else { return nil }
        return (Array(bytes[posicao..<(posicao + quantidade)]), posicao + quantidade)
    }
}

/// Partes da chave pública RSA, sem zeros à esquerda. Entram na conta do código de pareamento.
struct ChaveRSA: Equatable {
    var modulo: [UInt8]
    var expoente: [UInt8]

    init?(pkcs1 bytes: [UInt8]) {
        guard let corpo = DER.ler(bytes, em: 0, marca: 0x30),
              let n = DER.ler(corpo.conteudo, em: 0, marca: 0x02),
              let e = DER.ler(corpo.conteudo, em: n.proxima, marca: 0x02)
        else { return nil }
        modulo = Array(n.conteudo.drop(while: { $0 == 0 }))
        expoente = Array(e.conteudo.drop(while: { $0 == 0 }))
    }

    init?(_ certificado: SecCertificate) {
        guard let chave = SecCertificateCopyKey(certificado),
              let dados = SecKeyCopyExternalRepresentation(chave, nil) as Data?
        else { return nil }
        self.init(pkcs1: Array(dados))
    }
}

/// Identidade deste iPhone perante as TVs Android: uma chave e um certificado criados no próprio aparelho.
enum Certificado {
    private static let etiqueta = Data("controle-tv.chave".utf8)
    private static let chaveNoCofre = "certificado-android"
    private static let trava = NSLock()

    static func identidade() throws -> (identidade: SecIdentity, certificado: SecCertificate) {
        trava.lock()
        defer { trava.unlock() }
        if let pronta = buscar() { return pronta }
        try criar()
        guard let nova = buscar() else { throw ErroTV.falha("Não consegui criar a chave deste iPhone para a TV.") }
        return nova
    }

    private static func buscar() -> (identidade: SecIdentity, certificado: SecCertificate)? {
        guard let esperado = Cofre.ler(chaveNoCofre) else { return nil }
        let pedido: [String: Any] = [
            kSecClass as String: kSecClassIdentity,
            kSecReturnRef as String: true,
            kSecMatchLimit as String: kSecMatchLimitAll,
        ]
        var resultado: CFTypeRef?
        guard SecItemCopyMatching(pedido as CFDictionary, &resultado) == errSecSuccess,
              let itens = resultado as? [AnyObject]
        else { return nil }
        for item in itens {
            let identidade = item as! SecIdentity
            var certificado: SecCertificate?
            guard SecIdentityCopyCertificate(identidade, &certificado) == errSecSuccess, let certificado else { continue }
            if SecCertificateCopyData(certificado) as Data == esperado { return (identidade, certificado) }
        }
        return nil
    }

    private static func criar() throws {
        SecItemDelete([
            kSecClass as String: kSecClassKey,
            kSecAttrApplicationTag as String: etiqueta,
        ] as CFDictionary)

        let ajustes: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
            kSecAttrKeySizeInBits as String: 2048,
            kSecPrivateKeyAttrs as String: [
                kSecAttrIsPermanent as String: true,
                kSecAttrApplicationTag as String: etiqueta,
                kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock,
            ] as [String: Any],
        ]
        var erro: Unmanaged<CFError>?
        guard let chave = SecKeyCreateRandomKey(ajustes as CFDictionary, &erro) else {
            throw ErroTV.falha("Não consegui criar a chave deste iPhone para a TV.")
        }
        let dados = Data(try montar(chave: chave))
        guard let certificado = SecCertificateCreateWithData(nil, dados as CFData) else {
            throw ErroTV.falha("O certificado deste iPhone saiu inválido.")
        }
        let item: [String: Any] = [
            kSecClass as String: kSecClassCertificate,
            kSecValueRef as String: certificado,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock,
        ]
        let status = SecItemAdd(item as CFDictionary, nil)
        guard status == errSecSuccess || status == errSecDuplicateItem else {
            throw ErroTV.falha("Não consegui guardar o certificado (erro \(status)).")
        }
        Cofre.gravar(dados, em: chaveNoCofre)
    }

    /// Certificado X.509 v3 autoassinado (RSA + SHA-256).
    static func montar(chave: SecKey) throws -> [UInt8] {
        guard let publica = SecKeyCopyPublicKey(chave),
              let pkcs1 = SecKeyCopyExternalRepresentation(publica, nil) as Data?
        else { throw ErroTV.falha("Não consegui ler a chave deste iPhone.") }

        var serie = [UInt8](repeating: 0, count: 8)
        _ = SecRandomCopyBytes(kSecRandomDefault, serie.count, &serie)
        serie[0] = (serie[0] & 0x7F) | 0x01

        let corpo = corpoDoCertificado(chavePublica: Array(pkcs1), serie: serie)
        guard let assinatura = SecKeyCreateSignature(
            chave, .rsaSignatureMessagePKCS1v15SHA256, Data(corpo) as CFData, nil
        ) as Data? else { throw ErroTV.falha("Não consegui assinar o certificado.") }
        return DER.sequencia(corpo, algoritmoDaAssinatura, DER.bloco(0x03, [0] + Array(assinatura)))
    }

    // sha256WithRSAEncryption
    private static let algoritmoDaAssinatura = DER.sequencia(
        [0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x0B], [0x05, 0x00]
    )
    // rsaEncryption
    private static let algoritmoDaChave = DER.sequencia(
        [0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01], [0x05, 0x00]
    )

    static func corpoDoCertificado(chavePublica: [UInt8], serie: [UInt8]) -> [UInt8] {
        let nomeComum = DER.sequencia([0x06, 0x03, 0x55, 0x04, 0x03], DER.bloco(0x0C, Array("Controle TV".utf8)))
        let nome = DER.sequencia(DER.bloco(0x31, nomeComum))
        let validade = DER.sequencia(
            DER.bloco(0x17, Array("240101000000Z".utf8)),
            DER.bloco(0x17, Array("491231235959Z".utf8))
        )
        let chave = DER.sequencia(algoritmoDaChave, DER.bloco(0x03, [0] + chavePublica))
        // basicConstraints: CA verdadeiro, profundidade 0
        let restricoes = DER.sequencia(
            [0x06, 0x03, 0x55, 0x1D, 0x13],
            DER.bloco(0x04, DER.sequencia([0x01, 0x01, 0xFF], DER.inteiro([0])))
        )
        return DER.sequencia(
            DER.bloco(0xA0, DER.inteiro([2])),
            DER.inteiro(serie),
            algoritmoDaAssinatura,
            nome,
            validade,
            nome,
            chave,
            DER.bloco(0xA3, DER.sequencia(restricoes))
        )
    }
}
