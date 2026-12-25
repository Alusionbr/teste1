import Foundation

/// Procura TVs testando cada endereço da rede do iPhone. Não usa busca por multicast
/// porque a Apple só libera isso com autorização especial.
enum Descoberta {
    static func procurar(progresso: @escaping @Sendable (Double) -> Void) async throws -> [TV] {
        guard let meu = Rede.enderecoDoIPhone() else { throw ErroTV.semWiFi }
        let alvos = enderecos(aPartirDe: meu)
        var achadas: [TV] = []
        var feitos = 0
        await withTaskGroup(of: TV?.self) { grupo in
            var fila = alvos.makeIterator()
            for _ in 0..<48 {
                guard let endereco = fila.next() else { break }
                grupo.addTask { await identificar(endereco) }
            }
            for await tv in grupo {
                if let tv { achadas.append(tv) }
                feitos += 1
                progresso(Double(feitos) / Double(alvos.count))
                if !Task.isCancelled, let endereco = fila.next() {
                    grupo.addTask { await identificar(endereco) }
                }
            }
        }
        return achadas.sorted { $0.nome.localizedCaseInsensitiveCompare($1.nome) == .orderedAscending }
    }

    /// Os outros 253 endereços da mesma faixa (x.x.x.1 a x.x.x.254).
    static func enderecos(aPartirDe meu: String) -> [String] {
        let partes = meu.split(separator: ".")
        guard partes.count == 4 else { return [] }
        let faixa = partes.prefix(3).joined(separator: ".")
        return (1...254).map { "\(faixa).\($0)" }.filter { $0 != meu }
    }

    /// Descobre se há uma TV compatível no endereço e qual é o sistema dela.
    static func identificar(_ endereco: String, prazo: TimeInterval = 1.2) async -> TV? {
        async let samsung = Rede.portaAberta(endereco, 8001, prazo: prazo)
        async let roku = Rede.portaAberta(endereco, 8060, prazo: prazo)
        async let android = Rede.portaAberta(endereco, 6466, prazo: prazo)
        let abertas = await (samsung: samsung, roku: roku, android: android)

        if abertas.samsung, let info = await InfoSamsung.buscar(endereco) {
            return TV(id: info.id, nome: info.nome, sistema: .samsung, endereco: endereco, mac: info.mac, modelo: info.modelo)
        }
        if abertas.roku, let tv = await identificarRoku(endereco) { return tv }
        if abertas.android { return await identificarAndroid(endereco) }
        return nil
    }

    private static func identificarRoku(_ endereco: String) async -> TV? {
        guard let resposta = try? await Rede.pedir("http://\(endereco):8060/query/device-info") else { return nil }
        let texto = String(decoding: resposta.dados, as: UTF8.self)
        guard let serie = XMLSimples.valor("serial-number", em: texto) else { return nil }
        let nome = XMLSimples.valor("user-device-name", em: texto)
            ?? XMLSimples.valor("friendly-device-name", em: texto)
            ?? "TV Roku"
        return TV(
            id: "roku-\(serie)", nome: nome, sistema: .roku, endereco: endereco,
            mac: XMLSimples.valor("wifi-mac", em: texto),
            modelo: XMLSimples.valor("friendly-model-name", em: texto)
        )
    }

    private static func identificarAndroid(_ endereco: String) async -> TV {
        var nome: String?
        var modelo: String?
        var id: String?
        // O Chromecast embutido na TV informa o nome que o dono deu a ela.
        if let resposta = try? await Rede.pedir("http://\(endereco):8008/ssdp/device-desc.xml", prazo: 2) {
            let texto = String(decoding: resposta.dados, as: UTF8.self)
            nome = XMLSimples.valor("friendlyName", em: texto)
            modelo = XMLSimples.valor("modelName", em: texto)
            id = XMLSimples.valor("UDN", em: texto)
        }
        return TV(
            id: id ?? "android-\(endereco)", nome: nome ?? "Android TV", sistema: .android,
            endereco: endereco, mac: nil, modelo: modelo
        )
    }
}
