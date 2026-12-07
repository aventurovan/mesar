import WidgetKit
import SwiftUI

// Widżety MeSAR (ekran główny i blokady) — ten sam wygląd co Live Activity: czarne tło, żółty akcent, SOS czerwony.
// Stan: MesarWidgetState z grupy aplikacji (zapisuje aplikacja przy każdej zmianie, najwyżej co 15 s). Dotknięcie → mesar://…

struct MesarEntry: TimelineEntry {
    let date: Date
    let st: MesarWidgetState?
}

struct MesarProvider: TimelineProvider {
    func placeholder(in context: Context) -> MesarEntry { MesarEntry(date: Date(), st: sample) }
    func getSnapshot(in context: Context, completion: @escaping (MesarEntry) -> Void) {
        completion(MesarEntry(date: Date(), st: context.isPreview ? sample : MesarWidgetState.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MesarEntry>) -> Void) {
        // aplikacja odświeża widżet sama (WidgetCenter.reloadAllTimelines); co 15 min ponowny odczyt na wszelki wypadek
        completion(Timeline(entries: [MesarEntry(date: Date(), st: MesarWidgetState.load())], policy: .after(Date().addingTimeInterval(900))))
    }
    var sample: MesarWidgetState {
        MesarWidgetState(action: "Poszukiwania — Wapienica", started: Date().addingTimeInterval(-4500).timeIntervalSince1970 * 1000,
                         state: .init(sector: "S-03", team: "STP-01", status: "Sprawdzanie sektora", due: "17:30", unread: 2,
                                      last: "Zbiórka przy zaporze 17:15", link: "radio · internet", sos: "", queued: 0),
                         updated: Date().timeIntervalSince1970 * 1000)
    }
}

private extension View {
    @ViewBuilder func mesarBackground() -> some View {
        if #available(iOSApplicationExtension 17.0, *) { self.containerBackground(Color.black, for: .widget) }
        else { self.padding(12).background(Color.black) }
    }
}

private func started(_ st: MesarWidgetState) -> Date { Date(timeIntervalSince1970: st.started / 1000) }
private func stale(_ st: MesarWidgetState) -> Bool { Date().timeIntervalSince1970 * 1000 - st.updated > 10 * 60 * 1000 }
private func hhmm(_ ms: Double) -> String { let f = DateFormatter(); f.dateFormat = "HH:mm"; return f.string(from: Date(timeIntervalSince1970: ms / 1000)) }

struct NoAction: View {
    let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) { Image(systemName: "location.north.fill").foregroundStyle(mYellow); Text("MeSAR").font(.system(size: 15, weight: .heavy)).foregroundStyle(.white) }
            Spacer(minLength: 0)
            Text(text).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.85)).lineLimit(3)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct StatusSmall: View {
    let st: MesarWidgetState
    var body: some View {
        let s = st.state
        VStack(alignment: .leading, spacing: 3) {
            if !s.sos.isEmpty {
                Text(s.sos).font(.system(size: 13, weight: .heavy)).foregroundStyle(.white).lineLimit(1)
                    .padding(.horizontal, 6).padding(.vertical, 3).frame(maxWidth: .infinity, alignment: .leading).background(mRed).clipShape(RoundedRectangle(cornerRadius: 6))
            } else {
                HStack {
                    Text("MeSAR").font(.system(size: 12, weight: .heavy)).foregroundStyle(mYellow)
                    Spacer()
                    Text(started(st), style: .timer).font(.system(size: 12, weight: .semibold).monospacedDigit()).foregroundStyle(.white.opacity(0.8)).multilineTextAlignment(.trailing).frame(maxWidth: 70)
                }
            }
            Text(s.sector.isEmpty ? "—" : s.sector).font(.system(size: 34, weight: .heavy)).foregroundStyle(mYellow).minimumScaleFactor(0.6).lineLimit(1)
            Text(s.team.isEmpty ? "bez zespołu" : s.team).font(.system(size: 14, weight: .bold)).foregroundStyle(.white).lineLimit(1)
            Text(s.status).font(.system(size: 12)).foregroundStyle(.white.opacity(0.8)).lineLimit(1)
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                if s.unread > 0 { Label("\(s.unread)", systemImage: "tray.full.fill").font(.system(size: 12, weight: .bold)).foregroundStyle(.black).padding(.horizontal, 6).padding(.vertical, 2).background(mYellow).clipShape(Capsule()) }
                if !s.due.isEmpty { Text("↩ \(s.due)").font(.system(size: 12, weight: .bold).monospacedDigit()).foregroundStyle(.white) }
                Spacer(minLength: 0)
            }
            if stale(st) { Text("stan z \(hhmm(st.updated))").font(.system(size: 10)).foregroundStyle(.white.opacity(0.55)) }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct StatusMedium: View {
    let st: MesarWidgetState
    var body: some View {
        let s = st.state
        HStack(alignment: .top, spacing: 12) {
            StatusSmall(st: st).frame(width: 130)
            VStack(alignment: .leading, spacing: 4) {
                Text(st.action).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.85)).lineLimit(1)
                if !s.due.isEmpty {
                    HStack(alignment: .firstTextBaseline, spacing: 4) { Text("powrót").font(.system(size: 12)).foregroundStyle(.white.opacity(0.7)); Text(s.due).font(.system(size: 22, weight: .bold).monospacedDigit()).foregroundStyle(.white) }
                }
                Text(s.last.isEmpty ? "Brak nowych wiadomości" : s.last).font(.system(size: 14)).foregroundStyle(.white).lineLimit(3)
                Spacer(minLength: 0)
                Text(s.queued > 0 ? "\(s.link) · kolejka \(s.queued)" : s.link).font(.system(size: 12)).foregroundStyle(s.link == "brak łączności" ? mRed : .white.opacity(0.7)).lineLimit(1)
            }
        }
    }
}

struct StatusView: View {
    @Environment(\.widgetFamily) var family
    let entry: MesarEntry
    var body: some View {
        Group {
            if let st = entry.st, !st.action.isEmpty {
                switch family {
                case .accessoryRectangular:
                    VStack(alignment: .leading, spacing: 0) {
                        Text(st.state.sos.isEmpty ? "\(st.state.sector.isEmpty ? "MeSAR" : st.state.sector) · \(st.state.team)" : st.state.sos).font(.headline).lineLimit(1)
                        Text(st.state.status).font(.caption).lineLimit(1)
                        Text(st.state.due.isEmpty ? (st.state.unread > 0 ? "wiadomości: \(st.state.unread)" : st.state.link) : "powrót \(st.state.due)").font(.caption).lineLimit(1)
                    }
                case .accessoryCircular:
                    ZStack {
                        AccessoryWidgetBackground()
                        VStack(spacing: 0) {
                            Text(st.state.sos.isEmpty ? (st.state.sector.isEmpty ? "—" : st.state.sector) : "SOS").font(.system(size: 13, weight: .heavy)).minimumScaleFactor(0.6)
                            if st.state.unread > 0 { Text("✉ \(st.state.unread)").font(.system(size: 11, weight: .bold)) }
                        }
                    }
                case .accessoryInline:
                    Text(st.state.sos.isEmpty ? "\(st.state.sector) · \(st.state.status)" : st.state.sos)
                case .systemMedium:
                    StatusMedium(st: st)
                default:
                    StatusSmall(st: st)
                }
            } else if entry.st == nil {
                if family == .accessoryInline || family == .accessoryCircular || family == .accessoryRectangular { Text("MeSAR") }
                else { NoAction(text: "Otwórz MeSAR, aby pokazać stan akcji") }
            } else {
                if family == .accessoryInline || family == .accessoryCircular || family == .accessoryRectangular { Text("MeSAR · brak akcji") }
                else { NoAction(text: "Brak akcji") }
            }
        }
        .mesarBackground()
        .widgetURL(URL(string: "mesar://wiad"))
    }
}

struct MesarStatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MesarStatus", provider: MesarProvider()) { entry in StatusView(entry: entry) }
            .configurationDisplayName("MeSAR — akcja")
            .description("Mój sektor, zespół, status, powrót i wiadomości od dowódcy.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

// Skróty: działają zawsze (bez danych z aplikacji) — otwierają od razu wybrany ekran
struct ShortcutButton: View {
    let icon: String, title: String, url: String, tint: Color
    var body: some View {
        Link(destination: URL(string: url)!) {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 22, weight: .bold)).foregroundStyle(tint)
                Text(title).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
            }.frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.white.opacity(0.08)).clipShape(RoundedRectangle(cornerRadius: 12))
        }
    }
}

struct ShortcutsView: View {
    @Environment(\.widgetFamily) var family
    var body: some View {
        Group {
            switch family {
            case .accessoryCircular:
                ZStack { AccessoryWidgetBackground(); Image(systemName: "exclamationmark.bubble.fill").font(.system(size: 20, weight: .bold)) }
                    .widgetURL(URL(string: "mesar://meldunki"))
            case .systemSmall:
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) { Image(systemName: "location.north.fill").foregroundStyle(mYellow); Text("MeSAR").font(.system(size: 14, weight: .heavy)).foregroundStyle(.white) }
                    Spacer(minLength: 0)
                    Image(systemName: "exclamationmark.bubble.fill").font(.system(size: 30, weight: .bold)).foregroundStyle(mYellow)
                    Text("Meldunek").font(.system(size: 16, weight: .bold)).foregroundStyle(.white)
                }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .widgetURL(URL(string: "mesar://meldunki"))
            default:
                HStack(spacing: 8) {
                    ShortcutButton(icon: "tray.full.fill", title: "Wiadomości", url: "mesar://wiad", tint: mYellow)
                    ShortcutButton(icon: "exclamationmark.bubble.fill", title: "Meldunek", url: "mesar://meldunki", tint: mYellow)
                    ShortcutButton(icon: "map.fill", title: "Mapa", url: "mesar://mapa", tint: mYellow)
                    ShortcutButton(icon: "sos.circle.fill", title: "SOS", url: "mesar://sos", tint: mRed)
                }
            }
        }.mesarBackground()
    }
}

struct MesarShortcutsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MesarSkroty", provider: MesarProvider()) { _ in ShortcutsView() }
            .configurationDisplayName("MeSAR — skróty")
            .description("Wiadomości, meldunek, mapa i SOS jednym dotknięciem. SOS otwiera ekran meldunków — wysłanie trzeba potwierdzić w aplikacji.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    }
}
