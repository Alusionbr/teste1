import SwiftUI

/// Pareamento com Android/Google TV: a TV mostra um código e a pessoa digita aqui.
struct TelaPareamento: View {
    let tv: TV

    @EnvironmentObject private var modelo: Modelo
    @Environment(\.dismiss) private var fechar
    @FocusState private var focado: Bool
    @State private var pareamento: PareamentoAndroid?
    @State private var codigo = ""
    @State private var erro: String?
    @State private var ocupado = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("A1B2C3", text: $codigo)
                        .font(.system(size: 34, weight: .semibold, design: .monospaced))
                        .multilineTextAlignment(.center)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                        .keyboardType(.asciiCapable)
                        .focused($focado)
                        .onChange(of: codigo) { _, novo in
                            let limpo = String(novo.uppercased().filter(\.isHexDigit).prefix(6))
                            if limpo != novo { codigo = limpo }
                        }
                } header: {
                    Text("Código que aparece na TV")
                } footer: {
                    if let erro {
                        Text(erro).foregroundStyle(.red)
                    } else {
                        Text("São 6 caracteres, com números e letras de A a F.")
                    }
                }
                Section {
                    Button(action: confirmar) {
                        if ocupado { ProgressView() } else { Text("Parear") }
                    }
                    .disabled(codigo.count != 6 || ocupado)
                    Button("Mostrar outro código") { Task { await pedirCodigo() } }
                        .disabled(ocupado)
                }
            }
            .navigationTitle(tv.nome)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { fechar() }
                }
            }
        }
        .task { await pedirCodigo() }
        .onDisappear {
            let atual = pareamento
            Task { await atual?.cancelar() }
        }
    }

    private func pedirCodigo() async {
        ocupado = true
        defer { ocupado = false }
        erro = nil
        codigo = ""
        let novo = PareamentoAndroid(endereco: tv.endereco)
        await pareamento?.cancelar()
        pareamento = novo
        do {
            try await novo.iniciar()
            focado = true
        } catch {
            self.erro = error.localizedDescription
        }
    }

    private func confirmar() {
        guard let pareamento else { return }
        ocupado = true
        erro = nil
        Task {
            defer { ocupado = false }
            do {
                try await pareamento.confirmar(codigo)
                await Central.unica.esquecer(tv)
                modelo.avisar("Pareado. Pode usar o controle.")
                fechar()
            } catch {
                self.erro = error.localizedDescription
            }
        }
    }
}
