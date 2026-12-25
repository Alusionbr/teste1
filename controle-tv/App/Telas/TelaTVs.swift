import SwiftUI

/// Lista de TVs salvas e busca na rede.
struct TelaTVs: View {
    @EnvironmentObject private var modelo: Modelo
    @Environment(\.dismiss) private var fechar
    @State private var endereco = ""
    @State private var testando = false
    @State private var falhouManual = false
    @State private var renomeando: TV?
    @State private var novoNome = ""

    var body: some View {
        NavigationStack {
            List {
                if !modelo.tvs.isEmpty { salvas }
                encontradas
                manual
            }
            .navigationTitle("TVs")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if modelo.tvs.count > 1 { EditButton() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Pronto") { fechar() }
                }
            }
            .alert("Nome da TV", isPresented: renomeandoAtivo) {
                TextField("Sala", text: $novoNome)
                Button("Cancelar", role: .cancel) {}
                Button("Salvar") {
                    if let tv = renomeando { modelo.renomear(tv, para: novoNome) }
                }
            }
        }
        .task {
            if modelo.tvs.isEmpty { await modelo.procurar() }
        }
    }

    private var renomeandoAtivo: Binding<Bool> {
        Binding(get: { renomeando != nil }, set: { if !$0 { renomeando = nil } })
    }

    private var salvas: some View {
        Section {
            ForEach(Array(modelo.tvs.enumerated()), id: \.element.id) { indice, tv in
                Button {
                    modelo.selecionar(tv)
                    fechar()
                } label: {
                    HStack(spacing: 12) {
                        Text("\(indice + 1)ª")
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                        descricao(tv)
                        Spacer()
                        if tv.id == modelo.tv?.id {
                            Image(systemName: "checkmark").accessibilityLabel("Selecionada")
                        }
                    }
                }
                .swipeActions(edge: .leading) {
                    Button("Renomear") {
                        novoNome = tv.nome
                        renomeando = tv
                    }
                    .tint(.blue)
                }
            }
            .onMove(perform: modelo.mover)
            .onDelete(perform: modelo.remover)
        } header: {
            Text("Minhas TVs")
        } footer: {
            Text("O widget usa esta ordem para saber qual TV comandar. Arraste para a direita para renomear.")
        }
    }

    private var encontradas: some View {
        Section("Na rede") {
            if modelo.procurando {
                ProgressView(value: modelo.progresso) { Text("Procurando TVs…") }
            } else {
                let novas = modelo.achadas.filter { !modelo.jaSalva($0) }
                ForEach(novas) { tv in
                    Button {
                        modelo.adicionar(tv)
                    } label: {
                        HStack {
                            descricao(tv)
                            Spacer()
                            Text("Adicionar").foregroundStyle(.blue)
                        }
                    }
                }
                if let erro = modelo.erroDaBusca {
                    Text(erro).foregroundStyle(.secondary)
                } else if modelo.jaProcurou && novas.isEmpty {
                    Text("Nenhuma TV nova. Confira se ela está ligada, no mesmo Wi-Fi, e se o acesso à Rede Local está permitido em Ajustes > Privacidade e Segurança.")
                        .foregroundStyle(.secondary)
                }
                Button("Procurar na rede") {
                    Task { await modelo.procurar() }
                }
            }
        }
    }

    private var manual: some View {
        Section {
            HStack {
                TextField("192.168.0.10", text: $endereco)
                    .keyboardType(.numbersAndPunctuation)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                if testando {
                    ProgressView()
                } else {
                    Button("Testar", action: testar)
                        .disabled(endereco.split(separator: ".").count != 4)
                }
            }
        } header: {
            Text("Pelo endereço IP")
        } footer: {
            if falhouManual {
                Text("Não encontrei uma TV compatível nesse endereço.")
            } else {
                Text("O endereço aparece na TV, nas configurações de rede.")
            }
        }
    }

    private func descricao(_ tv: TV) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(tv.nome).foregroundStyle(.primary)
            Text([tv.sistema.nome, tv.modelo, tv.endereco].compactMap { $0 }.joined(separator: " · "))
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    private func testar() {
        testando = true
        falhouManual = false
        Task {
            let achou = await modelo.adicionar(endereco: endereco.trimmingCharacters(in: .whitespaces))
            falhouManual = !achou
            if achou { endereco = "" }
            testando = false
        }
    }
}
