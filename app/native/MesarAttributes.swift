import ActivityKit
import Foundation

// Wspólne dla aplikacji i rozszerzenia widgetu (Live Activity MeSAR — ratownik w akcji)
struct MesarAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var sector: String      // „S-03” albo „”
        var team: String        // „STP-01”
        var status: String      // „Sprawdzanie sektora”
        var due: String         // „17:30” (powrót) albo „”
        var unread: Int         // nieprzeczytane wiadomości
        var last: String        // ostatnia wiadomość od dowódcy
        var link: String        // „radio · internet”, „radio”, „internet”, „brak łączności”
        var sos: String         // „” albo „SOS — Ryś” / „Twój SOS wysłany”
        var queued: Int         // meldunki w kolejce (bez zasięgu)
    }
    var action: String          // nazwa akcji
    var started: Date           // start akcji (licznik czasu)
}

// Widżety ekranu głównego i ekranu blokady (od 7.12.2026): aplikacja zapisuje stan do wspólnej grupy aplikacji,
// widżet go czyta. Wymaga App Group „group.pl.meshcoresouth.mesar” w podpisie (Signulous) — bez niej widżet stanu pokazuje
// „Otwórz MeSAR”, a widżet skrótów działa zawsze.
let mesarGroup = "group.pl.meshcoresouth.mesar"
struct MesarWidgetState: Codable {
    var action: String          // „” = brak akcji
    var started: Double         // ms od 1970
    var state: MesarAttributes.ContentState
    var updated: Double         // ms od 1970 — kiedy aplikacja ostatnio zapisała stan
    static func load() -> MesarWidgetState? {
        guard let d = UserDefaults(suiteName: mesarGroup)?.data(forKey: "widget") else { return nil }
        return try? JSONDecoder().decode(MesarWidgetState.self, from: d)
    }
}
