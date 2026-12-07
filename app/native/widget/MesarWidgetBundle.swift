import WidgetKit
import SwiftUI

@main
struct MesarWidgetBundle: WidgetBundle {
    var body: some Widget {
        MesarLiveActivity()
        MesarStatusWidget()
        MesarShortcutsWidget()
    }
}
