import SwiftUI

@main
struct ControleTVApp: App {
    @StateObject private var modelo = Modelo()
    @Environment(\.scenePhase) private var fase

    var body: some Scene {
        WindowGroup {
            TelaPrincipal()
                .environmentObject(modelo)
                .preferredColorScheme(.dark)
                .tint(Tema.texto)
        }
        .onChange(of: fase) { _, nova in
            if nova == .active { modelo.voltouParaFrente() }
        }
    }
}
