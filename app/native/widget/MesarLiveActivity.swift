import ActivityKit
import WidgetKit
import SwiftUI

// Live Activity ratownika: ekran blokady + Dynamic Island. Kolory MeSAR: czarne tło, żółty akcent, SOS czerwony.
let mYellow = Color(red: 1.0, green: 0.83, blue: 0.0)
let mRed = Color(red: 1.0, green: 0.18, blue: 0.18)

struct MesarLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MesarAttributes.self) { ctx in
            let s = ctx.state
            VStack(alignment: .leading, spacing: 8) {
                if !s.sos.isEmpty {
                    HStack { Image(systemName: "sos.circle.fill"); Text(s.sos).bold().lineLimit(1) }
                        .font(.system(size: 17)).foregroundStyle(.white).padding(.vertical, 6).padding(.horizontal, 10)
                        .frame(maxWidth: .infinity, alignment: .leading).background(mRed).clipShape(RoundedRectangle(cornerRadius: 10))
                }
                HStack(alignment: .firstTextBaseline) {
                    Text(ctx.attributes.action).font(.system(size: 15, weight: .semibold)).foregroundStyle(.white.opacity(0.85)).lineLimit(1)
                    Spacer()
                    Text(ctx.attributes.started, style: .timer).font(.system(size: 15, weight: .semibold).monospacedDigit()).foregroundStyle(.white.opacity(0.85)).multilineTextAlignment(.trailing).frame(maxWidth: 80)
                }
                HStack(alignment: .center, spacing: 12) {
                    Text(s.sector.isEmpty ? "—" : s.sector).font(.system(size: 34, weight: .heavy)).foregroundStyle(mYellow)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.team.isEmpty ? "bez zespołu" : s.team).font(.system(size: 17, weight: .bold)).foregroundStyle(.white).lineLimit(1)
                        Text(s.status).font(.system(size: 14)).foregroundStyle(.white.opacity(0.8)).lineLimit(1)
                    }
                    Spacer()
                    if !s.due.isEmpty {
                        VStack(alignment: .trailing, spacing: 0) {
                            Text("powrót").font(.system(size: 12)).foregroundStyle(.white.opacity(0.7))
                            Text(s.due).font(.system(size: 22, weight: .bold).monospacedDigit()).foregroundStyle(.white)
                        }
                    }
                }
                HStack(spacing: 8) {
                    if s.unread > 0 {
                        Label("\(s.unread)", systemImage: "tray.full.fill").font(.system(size: 14, weight: .bold)).foregroundStyle(.black)
                            .padding(.horizontal, 8).padding(.vertical, 3).background(mYellow).clipShape(Capsule())
                    }
                    Text(s.last.isEmpty ? "Brak nowych wiadomości" : s.last).font(.system(size: 14)).foregroundStyle(.white).lineLimit(1)
                    Spacer()
                    Text(s.queued > 0 ? "\(s.link) · kolejka \(s.queued)" : s.link).font(.system(size: 12)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
                }
            }
            .padding(14)
            .activityBackgroundTint(Color.black)
            .widgetURL(URL(string: "mesar://wiad"))
            .activitySystemActionForegroundColor(mYellow)
        } dynamicIsland: { ctx in
            let s = ctx.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.sector.isEmpty ? "—" : s.sector).font(.system(size: 26, weight: .heavy)).foregroundStyle(s.sos.isEmpty ? mYellow : mRed)
                        Text(s.team).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 2) {
                        if !s.due.isEmpty { Text("powrót \(s.due)").font(.system(size: 14, weight: .bold).monospacedDigit()) }
                        Text(ctx.attributes.started, style: .timer).font(.system(size: 13).monospacedDigit()).foregroundStyle(.secondary).multilineTextAlignment(.trailing)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 4) {
                        if !s.sos.isEmpty { Text(s.sos).font(.system(size: 15, weight: .bold)).foregroundStyle(mRed).lineLimit(1) }
                        HStack {
                            if s.unread > 0 { Label("\(s.unread)", systemImage: "tray.full.fill").foregroundStyle(mYellow).font(.system(size: 13, weight: .bold)) }
                            Text(s.last.isEmpty ? s.status : s.last).font(.system(size: 14)).lineLimit(1)
                            Spacer()
                            Text(s.link).font(.system(size: 12)).foregroundStyle(.secondary)
                        }
                    }
                }
            } compactLeading: {
                Text(s.sector.isEmpty ? "MeSAR" : s.sector).font(.system(size: 14, weight: .heavy)).foregroundStyle(s.sos.isEmpty ? mYellow : mRed)
            } compactTrailing: {
                if !s.sos.isEmpty { Image(systemName: "sos").foregroundStyle(mRed) }
                else if s.unread > 0 { Label("\(s.unread)", systemImage: "tray.full.fill").font(.system(size: 13, weight: .bold)).foregroundStyle(mYellow) }
                else { Text(s.due.isEmpty ? "" : s.due).font(.system(size: 13, weight: .semibold).monospacedDigit()) }
            } minimal: {
                if !s.sos.isEmpty { Image(systemName: "sos").foregroundStyle(mRed) }
                else if s.unread > 0 { Text("\(s.unread)").font(.system(size: 13, weight: .bold)).foregroundStyle(mYellow) }
                else { Image(systemName: "location.north.fill").foregroundStyle(mYellow) }
            }
            .keylineTint(mYellow)
        }
    }
}
