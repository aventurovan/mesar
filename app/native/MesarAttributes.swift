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
