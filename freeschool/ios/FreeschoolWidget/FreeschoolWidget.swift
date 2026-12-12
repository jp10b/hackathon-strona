import SwiftUI
import WidgetKit

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> SchoolEntry { SchoolEntry(date: .now, rooms: [], error: nil) }

    func getSnapshot(in context: Context, completion: @escaping (SchoolEntry) -> Void) {
        Task { completion(await load()) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SchoolEntry>) -> Void) {
        Task {
            let entry = await load()
            completion(Timeline(entries: [entry], policy: .after(.now.addingTimeInterval(15 * 60))))
        }
    }

    private func load() async -> SchoolEntry {
        do {
            let rooms = try await SupabaseREST.fromConfig().school()
            return SchoolEntry(date: .now, rooms: rooms, error: nil)
        } catch {
            return SchoolEntry(date: .now, rooms: [], error: "Brak połączenia")
        }
    }
}

struct FreeschoolWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FreeschoolSchool", provider: Provider()) { entry in
            SchoolWidgetView(entry: entry)
                .containerBackground(for: .widget) { BlueprintGrid() }
        }
        .configurationDisplayName("Równowaga szkoły")
        .description("Średni indeks równowagi i klasa, która wymaga uwagi.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

@main
struct FreeschoolWidgets: WidgetBundle {
    var body: some Widget { FreeschoolWidget() }
}
