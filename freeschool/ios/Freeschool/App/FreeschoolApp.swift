import SwiftUI

@main
struct FreeschoolApp: App {
    @State private var store = SchoolStore()
    @Environment(\.scenePhase) private var phase

    init() {
        Notifier.registerBackgroundTask()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(Palette.ink)
                .onAppear {
                    Notifier.shared.setUp()
                    Notifier.shared.onOpenRoom = { [store] id in store.openRoom(id) }
                    Notifier.shared.onOpenAlerts = { [store] in store.selectedTab = .alerts }
                }
                .task {
                    // parametry do zrzutów ekranu z symulatora: -fsNoPrompt YES -fsTab alerts -fsRoom "Sala 103"
                    let d = UserDefaults.standard
                    if !d.bool(forKey: "fsNoPrompt") { await Notifier.shared.requestPermission() }
                    switch d.string(forKey: "fsTab") {
                    case "alerts": store.selectedTab = .alerts
                    case "settings": store.selectedTab = .settings
                    default: break
                    }
                    if d.bool(forKey: "fsPing") {
                        do {
                            try await ControlAPI.health()
                            log.info("ping panelu: OK \(ControlAPI.baseURLString)")
                            for _ in 0..<40 where store.rooms.isEmpty { try? await Task.sleep(for: .milliseconds(250)) }
                            if let r = store.rooms.first(where: { $0.room.name == "Sala 101" }) {
                                try await store.control(r.id, ["resume_auto": true])
                                log.info("sterowanie: OK, okno=\(store.room(r.id)?.state?.windowOpen ?? false) wentylator=\(store.room(r.id)?.state?.fanOn ?? false)")
                            }
                        } catch { log.error("ping/sterowanie: \(error.localizedDescription)") }
                    }
                    if d.bool(forKey: "fsWidget") { await WidgetSnapshot.render(store: store) }
                    if let name = d.string(forKey: "fsRoom") {
                        for _ in 0..<40 where store.rooms.isEmpty { try? await Task.sleep(for: .milliseconds(250)) }
                        if let r = store.rooms.first(where: { $0.room.name == name || $0.id == name }) { store.openRoom(r.id) }
                    }
                }
                .onOpenURL { url in
                    // freeschool://room/<id> – z widżetu i powiadomień
                    if url.host == "room", let id = url.pathComponents.dropFirst().first { store.openRoom(id) }
                    else if url.host == "alerts" { store.selectedTab = .alerts }
                }
                .onChange(of: phase, initial: true) { _, p in
                    // start także w stanie „inactive” (np. pod oknem zgody na powiadomienia) – dane od razu
                    if p == .background {
                        store.stop()
                        Notifier.scheduleBackgroundRefresh()
                    } else {
                        store.start()
                    }
                }
        }
    }
}

struct RootView: View {
    @Environment(SchoolStore.self) private var store

    var body: some View {
        @Bindable var store = store
        TabView(selection: $store.selectedTab) {
            NavigationStack(path: $store.path) {
                SchoolView()
                    .navigationDestination(for: String.self) { RoomView(roomId: $0) }
            }
            .tabItem { Label("Klasy", systemImage: "square.grid.2x2") }
            .tag(SchoolStore.Tab.school)

            NavigationStack {
                AlertsView()
            }
            .tabItem { Label("Alerty", systemImage: "bell") }
            .badge(store.events.filter { $0.isAlert && $0.createdAt > Date().addingTimeInterval(-3600) }.count)
            .tag(SchoolStore.Tab.alerts)

            NavigationStack {
                SettingsView()
            }
            .tabItem { Label("Ustawienia", systemImage: "gearshape") }
            .tag(SchoolStore.Tab.settings)
        }
    }
}
