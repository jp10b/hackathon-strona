import SwiftUI

/// Sterowanie salą przez API strony. Zmiana od razu widać w aplikacji (optymistycznie),
/// a przy błędzie wracamy do stanu z serwera i pokazujemy powód.
struct ControlsCard: View {
    let room: RoomSnapshot
    @Environment(SchoolStore.self) private var store
    @State private var busy = false
    @State private var error: String?
    @State private var blinds: Double = 0
    @State private var editingBlinds = false

    var body: some View {
        let state = room.state
        let manual = state?.isManual(room.settings) ?? false
        Card {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text("Sterowanie").font(.system(size: 18, weight: .semibold))
                    Spacer()
                    if busy { ProgressView().controlSize(.small) }
                }

                Toggle(isOn: Binding(get: { room.settings.autoMode }, set: { setAuto($0) })) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Tryb automatyczny").font(.system(size: 16, weight: .medium))
                        Text(autoCaption(manual: manual)).font(.system(size: 13)).foregroundStyle(Palette.inkSoft)
                    }
                }
                .tint(Palette.ink)
                .padding(14)
                .background(room.settings.autoMode && !manual ? Palette.goldWash : Palette.paperDeep.opacity(0.6),
                            in: RoundedRectangle(cornerRadius: 12, style: .continuous))

                if manual && room.settings.autoMode {
                    Button { send(["resume_auto": true]) } label: {
                        Label("Wróć do automatu", systemImage: "arrow.uturn.backward")
                            .font(.system(size: 14, weight: .medium))
                            .frame(maxWidth: .infinity).padding(.vertical, 10)
                            .background(Palette.card, in: RoundedRectangle(cornerRadius: 10))
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Palette.line))
                    }
                    .buttonStyle(.plain)
                }

                row("wind", "Okno", ["Zamknięte", "Otwarte"], state?.windowOpen == true ? 1 : 0) { i in
                    store.patchState(room.id) { $0.windowOpen = i == 1; if i == 1 { $0.heatingOn = false } }
                    send(["window_open": i == 1])
                }
                row("flame", "Ogrzewanie", ["Wył.", "Wł."], state?.heatingOn == true ? 1 : 0) { i in
                    store.patchState(room.id) { $0.heatingOn = i == 1 }
                    send(["heating_on": i == 1])
                }
                row("fan", "Wentylator", ["Wył.", "Wł."], state?.fanOn == true ? 1 : 0, spinning: state?.fanOn == true) { i in
                    store.patchState(room.id) { $0.fanOn = i == 1 }
                    send(["fan_on": i == 1])
                }

                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Label("Żaluzje", systemImage: "blinds.horizontal.closed").font(.system(size: 16))
                        Spacer()
                        Text("\(Int(editingBlinds ? blinds : Double(state?.blindsPct ?? 0)))% · \(blindsText)")
                            .font(.mono(12)).foregroundStyle(Palette.inkSoft)
                    }
                    Slider(value: $blinds, in: 0...100, step: 25) { e in
                        editingBlinds = e
                        if !e {
                            let v = Int(blinds)
                            store.patchState(room.id) { $0.blindsPct = v }
                            send(["blinds_pct": v])
                        }
                    }
                    .tint(Palette.ink)
                }

                if let error {
                    Label(error, systemImage: "exclamationmark.circle")
                        .font(.system(size: 13)).foregroundStyle(Palette.high)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .onAppear { blinds = Double(state?.blindsPct ?? 0) }
        .onChange(of: state?.blindsPct) { _, v in if !editingBlinds { blinds = Double(v ?? 0) } }
        .sensoryFeedback(.error, trigger: error)
    }

    private var blindsText: String {
        let v = Int(editingBlinds ? blinds : Double(room.state?.blindsPct ?? 0))
        return v == 0 ? "odsłonięte" : v == 100 ? "zasłonięte" : "przysłonięte"
    }

    private func autoCaption(manual: Bool) -> String {
        if !room.settings.autoMode { return "Sterujesz ręcznie" }
        if manual, let until = room.state?.overrideUntil { return "Ręcznie do \(Fmt.clock(until)), potem automat" }
        return "Automat pilnuje złotego środka"
    }

    private func row(_ icon: String, _ label: String, _ options: [String], _ value: Int, spinning: Bool = false, onChange: @escaping (Int) -> Void) -> some View {
        HStack {
            Label {
                Text(label).font(.system(size: 16))
            } icon: {
                Image(systemName: icon)
                    .symbolEffect(.rotate, options: .repeat(.continuous), isActive: spinning)
            }
            Spacer()
            Segmented(options: options, selected: value, onChange: onChange)
                .disabled(busy)
        }
    }

    private func setAuto(_ on: Bool) {
        busy = true; error = nil
        Task {
            defer { busy = false }
            do { try await store.setAutoMode(room.id, on) } catch { self.error = error.localizedDescription }
        }
    }

    private func send(_ changes: [String: Any]) {
        busy = true; error = nil
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        Task {
            defer { busy = false }
            do {
                try await store.control(room.id, changes)
            } catch {
                self.error = error.localizedDescription
                await store.refresh()
            }
        }
    }
}

/// Przełącznik segmentowy jak na stronie: zaznaczony segment = czarny.
struct Segmented: View {
    let options: [String]
    let selected: Int
    let onChange: (Int) -> Void
    @Namespace private var ns

    var body: some View {
        HStack(spacing: 2) {
            ForEach(options.indices, id: \.self) { i in
                Button {
                    guard i != selected else { return }
                    onChange(i)
                } label: {
                    Text(options[i])
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(i == selected ? .white : Palette.inkSoft)
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background {
                            if i == selected {
                                RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Palette.ink)
                                    .matchedGeometryEffect(id: "sel", in: ns)
                            }
                        }
                }
                .buttonStyle(.plain)
            }
        }
        .padding(3)
        .background(Palette.paperDeep, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Palette.line))
        .animation(.snappy(duration: 0.25), value: selected)
    }
}
