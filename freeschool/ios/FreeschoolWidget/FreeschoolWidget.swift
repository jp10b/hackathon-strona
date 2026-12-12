import SwiftUI
import WidgetKit

struct SchoolEntry: TimelineEntry {
    let date: Date
    let rooms: [RoomSnapshot]
    let error: String?

    var average: Int? {
        let b = rooms.compactMap { $0.summary.balance }
        return b.isEmpty ? nil : Int((Double(b.reduce(0, +)) / Double(b.count)).rounded())
    }
    var worst: RoomSnapshot? {
        rooms.filter { ($0.summary.balance ?? 100) < 100 }.min { ($0.summary.balance ?? 100) < ($1.summary.balance ?? 100) }
    }
    var tilt: Double {
        let t = rooms.filter { $0.reading != nil }.map { $0.summary.tilt }
        return t.isEmpty ? 0 : t.reduce(0, +) / Double(t.count)
    }
}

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

struct SchoolWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SchoolEntry

    var body: some View {
        switch family {
        case .accessoryCircular: circular
        case .accessoryRectangular: rectangular
        case .systemMedium: medium
        default: small
        }
    }

    private var circular: some View {
        Gauge(value: Double(entry.average ?? 0), in: 0...100) {
            Image(systemName: "scalemass")
        } currentValueLabel: {
            Text(entry.average.map(String.init) ?? "–")
        }
        .gaugeStyle(.accessoryCircular)
        .widgetURL(URL(string: "freeschool://school"))
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("freeschool").font(.system(size: 12, weight: .bold))
            Text("Równowaga \(entry.average.map { "\($0)%" } ?? "–")").font(.system(size: 15, weight: .semibold))
            Text(entry.worst.map { "Uwaga: \($0.room.name)" } ?? "Wszystkie sale w normie").font(.system(size: 12)).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(URL(string: entry.worst.map { "freeschool://room/\($0.id)" } ?? "freeschool://school"))
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                LogoMark(size: 18)
                Spacer()
                Text("\(entry.rooms.count) KLAS").font(.mono(9)).foregroundStyle(.white.opacity(0.7))
            }
            Spacer(minLength: 0)
            BlueprintScale(low: [], high: [], tilt: entry.tilt, showLabels: false, lineWidth: 2.2)
                .frame(height: 48)
            HStack(alignment: .firstTextBaseline, spacing: 1) {
                Text(entry.average.map(String.init) ?? "–").font(.system(size: 30, weight: .regular)).monospacedDigit()
                Text("%").font(.system(size: 13)).opacity(0.7)
            }
            .foregroundStyle(.white)
            Text(entry.worst.map { "Uwaga: \($0.room.name)" } ?? (entry.error ?? "Złoty środek"))
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(entry.worst == nil ? Palette.gold : Color(hex: 0xFFB896))
                .lineLimit(1)
        }
        .widgetURL(URL(string: entry.worst.map { "freeschool://room/\($0.id)" } ?? "freeschool://school"))
    }

    private var medium: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    LogoMark(size: 16)
                    Text("freeschool").font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
                }
                Spacer(minLength: 0)
                Text("ŚREDNIA").font(.mono(9)).tracking(1).foregroundStyle(.white.opacity(0.7))
                HStack(alignment: .firstTextBaseline, spacing: 1) {
                    Text(entry.average.map(String.init) ?? "–").font(.system(size: 34)).monospacedDigit()
                    Text("%").font(.system(size: 14)).opacity(0.7)
                }
                .foregroundStyle(.white)
                Text(entry.date, style: .time).font(.mono(9)).foregroundStyle(.white.opacity(0.6))
            }
            .frame(width: 100, alignment: .leading)

            VStack(spacing: 5) {
                ForEach(entry.rooms.prefix(5)) { r in
                    Link(destination: URL(string: "freeschool://room/\(r.id)")!) {
                        HStack(spacing: 8) {
                            Text(r.room.name).font(.system(size: 12, weight: .medium)).lineLimit(1)
                                .frame(width: 74, alignment: .leading)
                            HStack(spacing: 2) {
                                ForEach(MetricKey.allCases) { k in
                                    Capsule().fill(r.summary.status[k].map { Palette.status($0) } ?? .white.opacity(0.2)).frame(height: 4)
                                }
                            }
                            Text(r.summary.balance.map { "\($0)" } ?? "–").font(.mono(11, .medium)).frame(width: 26, alignment: .trailing)
                        }
                        .foregroundStyle(.white)
                    }
                }
                if entry.rooms.isEmpty {
                    Text(entry.error ?? "Brak klas").font(.system(size: 12)).foregroundStyle(.white.opacity(0.7))
                }
            }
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
