import SwiftUI
import WidgetKit

/// Tylko do zrzutów: renderuje widoki widżetu do PNG w Documents (-fsWidget YES).
enum WidgetSnapshot {
    @MainActor
    static func render(store: SchoolStore) async {
        for _ in 0..<60 where store.rooms.isEmpty { try? await Task.sleep(for: .milliseconds(250)) }
        let entry = SchoolEntry(date: .now, rooms: store.rooms, error: nil)
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let sizes: [(WidgetFamily, CGSize, String)] = [
            (.systemSmall, CGSize(width: 170, height: 170), "small"),
            (.systemMedium, CGSize(width: 364, height: 170), "medium"),
            (.accessoryRectangular, CGSize(width: 172, height: 76), "lock-rect"),
            (.accessoryCircular, CGSize(width: 76, height: 76), "lock-circle"),
        ]
        for (family, size, name) in sizes {
            let lock = family == .accessoryCircular || family == .accessoryRectangular
            let view = SchoolWidgetView(entry: entry, fixedFamily: family)
                .padding(lock ? 4 : 16)
                .frame(width: size.width, height: size.height)
                .background { if lock { Color.black } else { BlueprintGrid() } }
                .foregroundStyle(lock ? .white : Palette.ink)
                .clipShape(RoundedRectangle(cornerRadius: lock ? 12 : 22, style: .continuous))
                .environment(\.colorScheme, lock ? .dark : .light)
            let r = ImageRenderer(content: view)
            r.scale = 3
            if let data = r.uiImage?.pngData() {
                try? data.write(to: docs.appendingPathComponent("widget-\(name).png"))
            }
        }
        log.info("widżet: zapisano podglądy w \(docs.path)")
    }
}
