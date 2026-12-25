import Foundation

/// Porta única para mandar comandos. O app e o widget passam por aqui,
/// e a conexão com cada TV fica aberta para a próxima tecla sair na hora.
actor Central {
    static let unica = Central()

    private var controles: [String: (tv: TV, controle: ControleRemoto)] = [:]

    func enviar(_ tecla: Tecla, para tv: TV) async throws {
        guard tecla.funciona(em: tv.sistema) else { throw ErroTV.teclaInexistente }
        try await controle(de: tv).enviar(tecla)
    }

    func digitar(_ texto: String, em tv: TV) async throws {
        guard !texto.isEmpty else { return }
        try await controle(de: tv).digitar(texto)
    }

    func abrir(_ app: AppTV, em tv: TV) async throws {
        try await controle(de: tv).abrir(app)
    }

    /// Fecha a conexão. A próxima tecla abre outra.
    func esquecer(_ tv: TV) async {
        guard let atual = controles.removeValue(forKey: tv.id) else { return }
        await atual.controle.encerrar()
    }

    private func controle(de tv: TV) async -> ControleRemoto {
        if let atual = controles[tv.id] {
            if atual.tv.endereco == tv.endereco { return atual.controle }
            controles[tv.id] = nil
            await atual.controle.encerrar()
        }
        let novo: ControleRemoto
        switch tv.sistema {
        case .samsung: novo = ControleSamsung(tv: tv)
        case .roku: novo = ControleRoku(tv: tv)
        case .android: novo = ControleAndroid(tv: tv)
        }
        controles[tv.id] = (tv, novo)
        return novo
    }
}
