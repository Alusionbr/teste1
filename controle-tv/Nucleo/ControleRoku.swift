import Foundation

/// TVs com sistema Roku (várias Philco, AOC, Semp e TCL). Comandos simples por HTTP na porta 8060.
struct ControleRoku: ControleRemoto {
    let tv: TV

    private var base: String { "http://\(tv.endereco):8060" }

    func enviar(_ tecla: Tecla) async throws {
        if tecla == .energia {
            let (dados, _) = try await Rede.pedir("\(base)/query/device-info")
            let estado = XMLSimples.valor("power-mode", em: String(decoding: dados, as: UTF8.self))
            try await apertar(estado == "PowerOn" ? "PowerOff" : "PowerOn")
            return
        }
        guard let codigo = tecla.roku else { throw ErroTV.teclaInexistente }
        try await apertar(codigo)
    }

    func digitar(_ texto: String) async throws {
        for letra in texto {
            guard let codigo = String(letra).addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { continue }
            try await apertar("Lit_\(codigo)")
        }
    }

    func abrir(_ app: AppTV) async throws {
        let (_, status) = try await Rede.pedir("\(base)/launch/\(app.roku)", metodo: "POST")
        switch status {
        case 200..<300: return
        case 401, 403: throw ErroTV.rokuBloqueada
        case 404: throw ErroTV.appNaoInstalado
        default: throw ErroTV.falha("A TV respondeu com o erro \(status).")
        }
    }

    func encerrar() async {}

    private func apertar(_ codigo: String) async throws {
        let (_, status) = try await Rede.pedir("\(base)/keypress/\(codigo)", metodo: "POST")
        switch status {
        case 200..<300: return
        case 401, 403: throw ErroTV.rokuBloqueada
        default: throw ErroTV.falha("A TV respondeu com o erro \(status).")
        }
    }
}
