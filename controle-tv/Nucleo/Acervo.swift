import Foundation

/// Lista de TVs salvas. A ordem importa: o widget escolhe a TV pela posição (1ª, 2ª, 3ª).
enum Acervo {
    private static let chaveTVs = "tvs"
    private static let chaveSelecionada = "selecionada"
    private static let chaveErroWidget = "erroDoWidget"

    static var tvs: [TV] {
        get {
            guard let dados = UserDefaults.standard.data(forKey: chaveTVs) else { return [] }
            return (try? JSONDecoder().decode([TV].self, from: dados)) ?? []
        }
        set {
            UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: chaveTVs)
        }
    }

    static var selecionada: String? {
        get { UserDefaults.standard.string(forKey: chaveSelecionada) }
        set { UserDefaults.standard.set(newValue, forKey: chaveSelecionada) }
    }

    /// O widget não tem onde mostrar erro, então o motivo fica guardado para o app exibir.
    static var erroDoWidget: String? {
        get { UserDefaults.standard.string(forKey: chaveErroWidget) }
        set { UserDefaults.standard.set(newValue, forKey: chaveErroWidget) }
    }
}
