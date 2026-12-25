import SwiftUI

/// Escreve num campo de busca aberto na TV.
struct TelaTeclado: View {
    @EnvironmentObject private var modelo: Modelo
    @Environment(\.dismiss) private var fechar
    @FocusState private var focado: Bool
    @State private var texto = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Digitar na TV")
                .font(.system(size: 20, weight: .bold))
            TextField("Abra a busca na TV e escreva aqui", text: $texto)
                .focused($focado)
                .submitLabel(.send)
                .onSubmit(enviar)
                .autocorrectionDisabled()
                .padding(14)
                .background(Tema.tecla, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            Button(action: enviar) {
                Text("Enviar")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Tema.corpo)
            }
            .buttonStyle(EstiloTecla(fundo: Tema.texto))
            .frame(height: 48)
            .disabled(texto.isEmpty)
        }
        .foregroundStyle(Tema.texto)
        .padding(20)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(Tema.corpo.ignoresSafeArea())
        .onAppear { focado = true }
    }

    private func enviar() {
        guard !texto.isEmpty else { return }
        modelo.digitar(texto)
        fechar()
    }
}

struct TelaNumeros: View {
    private let colunas = Array(repeating: GridItem(.flexible(), spacing: 10), count: 3)

    var body: some View {
        LazyVGrid(columns: colunas, spacing: 10) {
            ForEach(Tecla.numeros.dropLast(), id: \.self) { tecla in
                BotaoTecla(tecla: tecla).frame(height: 72)
            }
            Color.clear.frame(height: 72)
            BotaoTecla(tecla: .n0).frame(height: 72)
            BotaoTecla(tecla: .ok).frame(height: 72)
        }
        .padding(20)
        .frame(maxHeight: .infinity)
        .background(Tema.corpo.ignoresSafeArea())
    }
}
