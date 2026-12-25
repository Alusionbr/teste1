import SwiftUI

/// Estado das telas do app.
@MainActor
final class Modelo: ObservableObject {
    @Published private(set) var tvs: [TV]
    @Published private(set) var selecionadaID: String?
    @Published private(set) var aviso: String?
    @Published private(set) var procurando = false
    @Published private(set) var progresso = 0.0
    @Published private(set) var achadas: [TV] = []
    @Published private(set) var jaProcurou = false
    @Published private(set) var erroDaBusca: String?
    @Published var pareando: TV?

    private var emAndamento = 0
    private var limparAviso: Task<Void, Never>?

    init() {
        #if DEBUG
        // Só para gerar as imagens de conferência na compilação automática.
        if ProcessInfo.processInfo.arguments.contains("-demonstracao") {
            tvs = [
                TV(id: "demo-1", nome: "Sala", sistema: .samsung, endereco: "192.168.0.10", mac: nil, modelo: nil),
                TV(id: "demo-2", nome: "Quarto", sistema: .roku, endereco: "192.168.0.11", mac: nil, modelo: nil),
            ]
            selecionadaID = "demo-1"
            return
        }
        #endif
        tvs = Acervo.tvs
        selecionadaID = Acervo.selecionada
    }

    var tv: TV? {
        tvs.first { $0.id == selecionadaID } ?? tvs.first
    }

    // MARK: - Comandos

    func apertar(_ tecla: Tecla) {
        // Se a TV estiver lenta, não acumula toques para sair todos depois.
        guard emAndamento < 6 else { return }
        comandar { try await Central.unica.enviar(tecla, para: $0) }
    }

    func abrir(_ app: AppTV) {
        comandar { try await Central.unica.abrir(app, em: $0) }
    }

    func digitar(_ texto: String) {
        comandar { try await Central.unica.digitar(texto, em: $0) }
    }

    private func comandar(_ acao: @escaping @Sendable (TV) async throws -> Void) {
        guard let tv else { return }
        emAndamento += 1
        let demora = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            guard !Task.isCancelled else { return }
            self?.avisar(
                tv.sistema == .samsung
                    ? "Falando com a TV. Se aparecer um pedido na tela dela, escolha Permitir."
                    : "Falando com a TV…",
                segundos: 45
            )
        }
        Task {
            defer { emAndamento -= 1 }
            do {
                try await acao(tv)
                demora.cancel()
                avisar(nil)
            } catch ErroTV.precisaParear {
                demora.cancel()
                avisar(nil)
                pareando = tv
            } catch {
                demora.cancel()
                avisar(error.localizedDescription, segundos: 8)
            }
        }
    }

    func avisar(_ texto: String?, segundos: Double = 5) {
        limparAviso?.cancel()
        aviso = texto
        guard texto != nil else { return }
        limparAviso = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(segundos * 1_000_000_000))
            guard !Task.isCancelled else { return }
            self?.aviso = nil
        }
    }

    func voltouParaFrente() {
        guard let erro = Acervo.erroDoWidget else { return }
        Acervo.erroDoWidget = nil
        avisar("O último toque no widget falhou. \(erro)", segundos: 10)
    }

    // MARK: - Lista de TVs

    func selecionar(_ tv: TV) {
        selecionadaID = tv.id
        Acervo.selecionada = tv.id
    }

    func adicionar(_ nova: TV) {
        if let indice = tvs.firstIndex(where: { $0.id == nova.id }) {
            tvs[indice].endereco = nova.endereco
            tvs[indice].mac = nova.mac ?? tvs[indice].mac
        } else {
            tvs.append(nova)
        }
        salvar()
        selecionar(nova)
    }

    func renomear(_ tv: TV, para nome: String) {
        let limpo = nome.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !limpo.isEmpty, let indice = tvs.firstIndex(where: { $0.id == tv.id }) else { return }
        tvs[indice].nome = limpo
        salvar()
    }

    func mover(de origem: IndexSet, para destino: Int) {
        tvs.move(fromOffsets: origem, toOffset: destino)
        salvar()
    }

    func remover(_ indices: IndexSet) {
        for indice in indices {
            let tv = tvs[indice]
            Cofre.apagar("samsung-\(tv.id)")
            Task { await Central.unica.esquecer(tv) }
        }
        tvs.remove(atOffsets: indices)
        salvar()
    }

    private func salvar() {
        Acervo.tvs = tvs
    }

    // MARK: - Busca

    func procurar() async {
        guard !procurando else { return }
        procurando = true
        erroDaBusca = nil
        achadas = []
        defer {
            procurando = false
            jaProcurou = true
        }
        // Na primeira vez o iOS pergunta sobre a rede local no meio da busca, e ela volta vazia.
        for _ in 0..<(jaProcurou ? 1 : 2) {
            progresso = 0
            do {
                achadas = try await Descoberta.procurar { [weak self] parte in
                    Task { @MainActor in self?.progresso = parte }
                }
            } catch {
                erroDaBusca = error.localizedDescription
                return
            }
            if !achadas.isEmpty || Task.isCancelled { break }
        }
        // O roteador pode ter trocado o endereço de uma TV que já estava salva.
        for achada in achadas {
            guard let indice = tvs.firstIndex(where: { $0.id == achada.id }) else { continue }
            tvs[indice].endereco = achada.endereco
        }
        salvar()
    }

    /// Procura num endereço só. Devolve `false` se não houver TV compatível nele.
    func adicionar(endereco: String) async -> Bool {
        guard let tv = await Descoberta.identificar(endereco, prazo: 4) else { return false }
        adicionar(tv)
        return true
    }

    func jaSalva(_ tv: TV) -> Bool {
        tvs.contains { $0.id == tv.id }
    }
}
