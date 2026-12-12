import SwiftUI

/// Wszystkie zdarzenia ze szkoły, alerty na górze uwagi. Dotknięcie → sala.
struct AlertsView: View {
    @Environment(SchoolStore.self) private var store
    @State private var onlyAlerts = true

    private var items: [RoomEvent] {
        store.events.filter { !onlyAlerts || $0.isAlert }
    }

    private var grouped: [(String, [RoomEvent])] {
        let cal = Calendar.current
        let groups = Dictionary(grouping: items) { e -> String in
            if cal.isDateInToday(e.createdAt) { return "Dzisiaj" }
            if cal.isDateInYesterday(e.createdAt) { return "Wczoraj" }
            return e.createdAt.formatted(.dateTime.day().month(.wide).locale(Locale(identifier: "pl_PL")))
        }
        return groups.map { ($0.key, $0.value.sorted { $0.id > $1.id }) }
            .sorted { ($0.1.first?.id ?? 0) > ($1.1.first?.id ?? 0) }
    }

    var body: some View {
        List {
            Section {
                Picker("Pokaż", selection: $onlyAlerts) {
                    Text("Alerty").tag(true)
                    Text("Wszystko").tag(false)
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }
            if items.isEmpty {
                ContentUnavailableView(onlyAlerts ? "Brak alertów" : "Brak zdarzeń",
                                       systemImage: "checkmark.seal",
                                       description: Text("Gdy któraś waga wyjdzie poza złoty środek, zobaczysz to tutaj i w powiadomieniu."))
                    .listRowBackground(Color.clear)
            }
            ForEach(grouped, id: \.0) { day, events in
                Section(day) {
                    ForEach(events) { e in
                        Button { store.openRoom(e.roomId) } label: {
                            EventRow(event: e, roomName: store.room(e.roomId)?.room.name)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.paper)
        .navigationTitle("Alerty")
        .refreshable { await store.refresh() }
        .onAppear { Notifier.shared.markAllRead() }
    }
}
