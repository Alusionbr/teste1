import Security
import XCTest
@testable import ControleTV

final class TestesDoNucleo: XCTestCase {
    private func hex(_ bytes: [UInt8]) -> String {
        bytes.map { String(format: "%02x", $0) }.joined()
    }

    // MARK: - Android TV: bytes iguais aos das definições oficiais do protocolo

    func testMensagensDoControle() {
        XCTAssertEqual(hex(MensagemAndroid.configurar(MensagemAndroid.recursos)), "0a1c08e704121718012201312a0961747672656d6f74653205312e302e30")
        XCTAssertEqual(hex(MensagemAndroid.ativar(MensagemAndroid.recursos)), "120308e704")
        XCTAssertEqual(hex(MensagemAndroid.responderPing(300)), "4a0308ac02")
        XCTAssertEqual(hex(MensagemAndroid.tecla(Tecla.mudo.android)), "520508a4011003")
        XCTAssertEqual(hex(MensagemAndroid.texto("ação", contador: 5, campo: 7)), "aa0116080510071a100801120c080410041a0661c3a7c3a36f")
        XCTAssertEqual(hex(MensagemAndroid.abrir(AppTV.youtube.android)), "d205190a1768747470733a2f2f7777772e796f75747562652e636f6d")
    }

    func testMensagensDoPareamento() {
        XCTAssertEqual(hex(PareamentoAndroid.pedido()), "080210c80152180a0961747672656d6f7465120b436f6e74726f6c65205456")
        XCTAssertEqual(hex(PareamentoAndroid.opcoes()), "080210c801a201080a04080310061801")
        XCTAssertEqual(hex(PareamentoAndroid.configuracao()), "080210c801f201080a04080310061001")
        XCTAssertEqual(
            hex(PareamentoAndroid.confirmacao(Array(0..<32))),
            "080210c801c202220a20000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
        )
    }

    func testCodigoDePareamento() throws {
        let meu = try XCTUnwrap(ChaveRSA(pkcs1: DER.sequencia(DER.inteiro([0xC1, 2, 3]), DER.inteiro([1, 0, 1]))))
        let daTV = try XCTUnwrap(ChaveRSA(pkcs1: DER.sequencia(DER.inteiro([0xD1, 5, 6]), DER.inteiro([1, 0, 1]))))
        XCTAssertEqual(meu.modulo, [0xC1, 2, 3])
        let segredo = try XCTUnwrap(PareamentoAndroid.segredo(codigo: "95b2c3", meu: meu, daTV: daTV))
        XCTAssertEqual(hex(segredo), "959699cddee0f22cc133be077c2c80c4b1d93338dd5b358f216a404604e836c9")
        XCTAssertNil(PareamentoAndroid.segredo(codigo: "96b2c3", meu: meu, daTV: daTV))
        XCTAssertNil(PareamentoAndroid.segredo(codigo: "95b2", meu: meu, daTV: daTV))
        XCTAssertNil(PareamentoAndroid.segredo(codigo: "zzzzzz", meu: meu, daTV: daTV))
    }

    func testLeituraDeMensagens() throws {
        let lida = try XCTUnwrap(LeitorProto(MensagemAndroid.configurar(615)))
        XCTAssertEqual(lida.mensagem(1)?.inteiro(1), 615)
        XCTAssertFalse(lida.tem(40))
        XCTAssertNil(LeitorProto([0x0A, 0x05, 0x01]), "mensagem cortada")
        XCTAssertNil(LeitorProto.varint([0x80], em: 0), "número incompleto")
    }

    func testCertificadoValidoParaOSistema() throws {
        let ajustes: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
            kSecAttrKeySizeInBits as String: 2048,
        ]
        let chave = try XCTUnwrap(SecKeyCreateRandomKey(ajustes as CFDictionary, nil))
        let dados = Data(try Certificado.montar(chave: chave))
        let certificado = try XCTUnwrap(SecCertificateCreateWithData(nil, dados as CFData))
        XCTAssertEqual(SecCertificateCopySubjectSummary(certificado) as String?, "Controle TV")
        let rsa = try XCTUnwrap(ChaveRSA(certificado))
        XCTAssertEqual(rsa.modulo.count, 256)
        XCTAssertEqual(rsa.expoente, [1, 0, 1])
    }

    // MARK: - Samsung

    func testInformacoesDaSamsung() throws {
        let json = """
        {"device":{"PowerState":"standby","TokenAuthSupport":"true","duid":"uuid:123","modelName":"UN50AU7700","name":"[TV] Sala","wifiMac":"aa:bb:cc:dd:ee:ff"}}
        """
        let info = try XCTUnwrap(InfoSamsung(Data(json.utf8)))
        XCTAssertEqual(info.id, "uuid:123")
        XCTAssertEqual(info.nome, "Sala")
        XCTAssertTrue(info.exigeToken)
        XCTAssertFalse(info.telaLigada)
        XCTAssertNil(InfoSamsung(Data("{}".utf8)))
    }

    func testEnderecoDaSamsung() {
        XCTAssertEqual(
            ControleSamsung.enderecoDoSoquete("10.0.0.5", seguro: true, token: "123")?.absoluteString,
            "wss://10.0.0.5:8002/api/v2/channels/samsung.remote.control?name=Q29udHJvbGUgVFY%3D&token=123"
        )
        XCTAssertEqual(
            ControleSamsung.enderecoDoSoquete("10.0.0.5", seguro: false, token: "123")?.absoluteString,
            "ws://10.0.0.5:8001/api/v2/channels/samsung.remote.control?name=Q29udHJvbGUgVFY%3D"
        )
    }

    func testRespostasDaSamsung() {
        XCTAssertEqual(ControleSamsung.interpretar(.string(#"{"event":"ms.channel.connect","data":{"token":"987"}}"#)), .conectado(token: "987"))
        XCTAssertEqual(ControleSamsung.interpretar(.string(#"{"event":"ms.channel.connect","data":{"token":987}}"#)), .conectado(token: "987"))
        XCTAssertEqual(ControleSamsung.interpretar(.string(#"{"event":"ms.channel.connect"}"#)), .conectado(token: nil))
        XCTAssertEqual(ControleSamsung.interpretar(.string(#"{"event":"ms.channel.unauthorized"}"#)), .recusado)
        XCTAssertEqual(ControleSamsung.interpretar(.string("lixo")), .outro)
    }

    func testTodasAsTeclasTemCodigo() {
        for tecla in Tecla.allCases {
            XCTAssertTrue(tecla.samsung.hasPrefix("KEY_"), tecla.rawValue)
            XCTAssertGreaterThan(tecla.android, 0, tecla.rawValue)
            XCTAssertFalse(tecla.simbolo.isEmpty)
        }
        XCTAssertEqual(Tecla.n9.android, 16)
        XCTAssertFalse(Tecla.fonte.funciona(em: .roku))
        XCTAssertTrue(Tecla.energia.funciona(em: .roku))
    }

    // MARK: - Rede

    func testRede() {
        let enderecos = Descoberta.enderecos(aPartirDe: "192.168.1.20")
        XCTAssertEqual(enderecos.count, 253)
        XCTAssertFalse(enderecos.contains("192.168.1.20"))
        XCTAssertEqual(Rede.pacoteDeAcordar(mac: "aa:bb:cc:dd:ee:ff")?.count, 102)
        XCTAssertNil(Rede.pacoteDeAcordar(mac: "aa:bb"))
        XCTAssertEqual(XMLSimples.valor("nome", em: "<a><nome>Sala &amp; Bar</nome></a>"), "Sala & Bar")
    }
}
