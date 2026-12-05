import Foundation
import Capacitor
import ActivityKit

// Wtyczka Capacitor: start / update / end Live Activity z JS (window.Capacitor.Plugins.LiveActivity) — js/liveact.js
@objc(LiveActivityPlugin)
public class LiveActivityPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiveActivityPlugin"
    public let jsName = "LiveActivity"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
    ]

    private var activity: Activity<MesarAttributes>?

    private func state(from call: CAPPluginCall) -> MesarAttributes.ContentState {
        return MesarAttributes.ContentState(
            sector: call.getString("sector") ?? "",
            team: call.getString("team") ?? "",
            status: call.getString("status") ?? "",
            due: call.getString("due") ?? "",
            unread: call.getInt("unread") ?? 0,
            last: call.getString("last") ?? "",
            link: call.getString("link") ?? "",
            sos: call.getString("sos") ?? "",
            queued: call.getInt("queued") ?? 0
        )
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": ActivityAuthorizationInfo().areActivitiesEnabled])
    }

    @objc func start(_ call: CAPPluginCall) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["ok": false]); return }
        let started = Date(timeIntervalSince1970: (call.getDouble("started") ?? Date().timeIntervalSince1970 * 1000) / 1000)
        let attrs = MesarAttributes(action: call.getString("action") ?? "Akcja", started: started)
        let st = state(from: call)
        do {
            for a in Activity<MesarAttributes>.activities { Task { await a.end(nil, dismissalPolicy: .immediate) } }
            activity = try Activity.request(attributes: attrs, content: .init(state: st, staleDate: nil), pushType: nil)
            call.resolve(["ok": true])
        } catch {
            call.reject("Live Activity: \(error.localizedDescription)")
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        let st = state(from: call)
        guard let a = activity ?? Activity<MesarAttributes>.activities.first else { call.resolve(["ok": false]); return }
        let alert = call.getString("alert")
        Task {
            if let t = alert, !t.isEmpty {   // ważna zmiana (SOS, nowe polecenie) — krótko rozświetla ekran blokady
                await a.update(.init(state: st, staleDate: nil), alertConfiguration: AlertConfiguration(title: "MeSAR", body: LocalizedStringResource(stringLiteral: t), sound: .default))
            } else {
                await a.update(.init(state: st, staleDate: nil))
            }
            call.resolve(["ok": true])
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        let acts = Activity<MesarAttributes>.activities
        activity = nil
        Task { for a in acts { await a.end(nil, dismissalPolicy: .immediate) }; call.resolve(["ok": true]) }
    }
}
