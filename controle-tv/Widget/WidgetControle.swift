import AppIntents
import SwiftUI
import WidgetKit

@main
struct PacoteDeWidgets: WidgetBundle {
    var body: some Widget {
        WidgetControle()
    }
}

struct AjustesDoWidget: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Controle da TV"
    static var description = IntentDescription("Escolha qual TV este widget comanda.")

    @Parameter(title: "Qual TV", default: .primeira)
    var posicao: PosicaoTV

    @Parameter(title: "Nome no widget", default: "TV")
    var nome: String
}

struct Quadro: TimelineEntry {
    let date: Date
    let posicao: PosicaoTV
    let nome: String
}

struct Provedor: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> Quadro {
        Quadro(date: .now, posicao: .primeira, nome: "TV")
    }

    func snapshot(for configuration: AjustesDoWidget, in context: Context) async -> Quadro {
        Quadro(date: .now, posicao: configuration.posicao, nome: configuration.nome)
    }

    func timeline(for configuration: AjustesDoWidget, in context: Context) async -> Timeline<Quadro> {
        Timeline(entries: [await snapshot(for: configuration, in: context)], policy: .never)
    }
}

struct WidgetControle: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "controle", intent: AjustesDoWidget.self, provider: Provedor()) { quadro in
            TelaDoWidget(quadro: quadro)
                .containerBackground(Tema.corpo, for: .widget)
        }
        .configurationDisplayName("Controle da TV")
        .description("Volume, setas e energia direto na tela de início.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}

struct TelaDoWidget: View {
    @Environment(\.widgetFamily) private var tamanho
    let quadro: Quadro

    var body: some View {
        Group {
            switch tamanho {
            case .systemSmall: pequeno
            case .systemMedium: medio
            default: grande
            }
        }
        .padding(12)
        .foregroundStyle(Tema.texto)
    }

    private var pequeno: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                botao(.energia, fundo: Tema.energia)
                botao(.mudo)
            }
            HStack(spacing: 8) {
                botao(.volumeMenos)
                botao(.volumeMais)
            }
        }
    }

    private var medio: some View {
        HStack(spacing: 12) {
            setas
                .aspectRatio(1, contentMode: .fit)
            VStack(spacing: 8) {
                HStack(spacing: 8) {
                    nome
                    botao(.energia, fundo: Tema.energia)
                        .frame(width: 52)
                }
                HStack(spacing: 8) {
                    botao(.voltar)
                    botao(.inicio)
                    botao(.mudo)
                }
                HStack(spacing: 8) {
                    botao(.volumeMenos)
                    legenda("VOL")
                    botao(.volumeMais)
                }
            }
        }
    }

    private var grande: some View {
        VStack(spacing: 10) {
            HStack(spacing: 8) {
                nome
                botao(.energia, fundo: Tema.energia)
                    .frame(width: 64)
            }
            .frame(height: 40)
            setas
                .aspectRatio(1, contentMode: .fit)
            HStack(spacing: 8) {
                botao(.voltar)
                botao(.inicio)
                botao(.mudo)
                botao(.reproduzir)
                botao(.pausar)
            }
            .frame(height: 42)
            HStack(spacing: 8) {
                botao(.volumeMenos)
                legenda("VOL")
                botao(.volumeMais)
                botao(.canalMenos)
                legenda("CANAL")
                botao(.canalMais)
            }
            .frame(height: 42)
        }
    }

    private var nome: some View {
        Text(quadro.nome)
            .font(.system(size: 15, weight: .semibold))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.leading, 4)
    }

    /// Setas em cruz com o OK no meio.
    private var setas: some View {
        Grid(horizontalSpacing: 4, verticalSpacing: 4) {
            GridRow {
                vazio
                botao(.cima)
                vazio
            }
            GridRow {
                botao(.esquerda)
                Button(intent: TeclaIntent(.ok, quadro.posicao)) {
                    Text("OK")
                        .font(.system(size: 15, weight: .bold))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Tema.texto, in: Circle())
                        .foregroundStyle(Tema.corpo)
                }
                .buttonStyle(.plain)
                botao(.direita)
            }
            GridRow {
                vazio
                botao(.baixo)
                vazio
            }
        }
    }

    private var vazio: some View {
        Color.clear.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func legenda(_ texto: String) -> some View {
        Text(texto)
            .font(.system(size: 11, weight: .semibold).width(.condensed))
            .foregroundStyle(Tema.legenda)
            .fixedSize()
    }

    private func botao(_ tecla: Tecla, fundo: Color = Tema.tecla) -> some View {
        Button(intent: TeclaIntent(tecla, quadro.posicao)) {
            Image(systemName: tecla.simbolo)
                .font(.system(size: 17, weight: .semibold))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(fundo, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tecla.nome)
    }
}
