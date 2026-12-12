import SwiftUI
import UserNotifications

struct SettingsView: View {
    @Environment(SchoolStore.self) private var store
    @State private var notifyEnabled = Notifier.shared.enabled
    @State private var notifyActions = Notifier.shared.includeActions
    @State private var muted = Notifier.shared.mutedRooms
    @State private var permission: UNAuthorizationStatus = .notDetermined
    @AppStorage(ControlAPI.urlKey) private var apiURL = ""
    @State private var password = ""
    @State private var panelStatus: String?
    @State private var checking = false
    @State private var testSent = false

    var body: some View {
        Form {
            Section {
                if permission == .denied {
                    Label("Powiadomienia są wyłączone w Ustawieniach iOS", systemImage: "bell.slash")
                        .foregroundStyle(Palette.high)
                    Button("Otwórz Ustawienia iOS") {
                        if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
                    }
                }
                Toggle("Alerty z sal", isOn: $notifyEnabled)
                    .onChange(of: notifyEnabled) { _, v in
                        Notifier.shared.enabled = v
                        if v { Task { await Notifier.shared.requestPermission(); await refreshPermission() } }
                    }
                Toggle("Także działania automatu", isOn: $notifyActions)
                    .onChange(of: notifyActions) { _, v in Notifier.shared.includeActions = v }
                    .disabled(!notifyEnabled)
                Button {
                    Notifier.shared.sendTest(room: store.rooms.first?.room.name ?? "Sala 101")
                    testSent = true
                } label: {
                    Label(testSent ? "Wysłano – zablokuj telefon na 5 s" : "Wyślij próbne powiadomienie", systemImage: "bell.badge")
                }
            } header: {
                Text("Powiadomienia")
            } footer: {
                Text("Telefon sprawdza dziennik sal na żywo, gdy aplikacja jest otwarta, a w tle co kilkanaście minut (o częstotliwości decyduje iOS). Alerty idą też na Slacka.")
            }

            if !store.rooms.isEmpty {
                Section("Powiadamiaj o salach") {
                    ForEach(store.rooms) { r in
                        Toggle(r.room.name, isOn: Binding(
                            get: { !muted.contains(r.id) },
                            set: { on in
                                if on { muted.remove(r.id) } else { muted.insert(r.id) }
                                Notifier.shared.mutedRooms = muted
                            }))
                    }
                }
            }

            Section {
                TextField(AppConfig.defaultApiURL.isEmpty ? "https://twoja-szkola.vercel.app" : AppConfig.defaultApiURL, text: $apiURL)
                    .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                SecureField("Hasło panelu (jeśli ustawione)", text: $password)
                HStack {
                    Button(checking ? "Sprawdzam…" : "Połącz z panelem") { Task { await connect() } }
                        .disabled(checking)
                    Spacer()
                    if let panelStatus { Text(panelStatus).font(.system(size: 13)).foregroundStyle(Palette.inkSoft).multilineTextAlignment(.trailing) }
                }
            } header: {
                Text("Panel (sterowanie)")
            } footer: {
                Text("Odczyty idą prosto z bazy szkoły. Sterowanie oknem, ogrzewaniem i wentylatorem przechodzi przez panel – podaj jego adres: komputer w tej samej sieci Wi‑Fi albo adres z Vercela. Puste pole = \(AppConfig.defaultApiURL.isEmpty ? "brak" : AppConfig.defaultApiURL).")
            }

            Section("Połączenie") {
                LabeledContent("Baza", value: AppConfig.supabaseURL?.host ?? "brak konfiguracji")
                LabeledContent("Na żywo (Realtime)", value: store.live ? "połączono" : "odpytywanie co 15 s")
                LabeledContent("Ostatnie dane", value: Fmt.relative(store.lastUpdated))
                if let error = store.error {
                    Text(error).font(.system(size: 13)).foregroundStyle(Palette.high)
                }
            }

            Section {
                HStack(spacing: 12) {
                    LogoMark(size: 40)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("freeschool").font(.system(size: 17, weight: .bold))
                        Text("Równowaga w sali · wersja \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0")")
                            .font(.system(size: 13)).foregroundStyle(Palette.inkSoft)
                    }
                }
            } footer: {
                Text("Aplikacja tylko czyta dane sal kluczem publicznym. Nie zbiera danych osobowych uczniów – czujniki mierzą warunki w sali, nie ludzi.")
            }
        }
        .navigationTitle("Ustawienia")
        .task { await refreshPermission() }
    }

    private func refreshPermission() async {
        permission = await Notifier.shared.permissionStatus()
    }

    private func connect() async {
        checking = true
        defer { checking = false }
        do {
            try await ControlAPI.health()
            if !password.isEmpty { try await ControlAPI.login(password: password) }
            panelStatus = "✓ połączono"
        } catch {
            panelStatus = error.localizedDescription
        }
    }
}
