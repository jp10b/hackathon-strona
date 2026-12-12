import SwiftUI

/// Ekran główny: stan całej szkoły i lista klas (jak „Wybierz klasę” na stronie).
struct SchoolView: View {
    @Environment(SchoolStore.self) private var store

    var body: some View {
        TimelineView(.periodic(from: .now, by: 5)) { ctx in
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header
                    if let error = store.error, store.rooms.isEmpty {
                        ErrorCard(message: error) { Task { await store.refresh() } }
                    }
                    hero(now: ctx.date)
                    stats(now: ctx.date)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Wybierz klasę").font(.system(size: 26, weight: .semibold)).tracking(-0.6)
                        Text("Dotknij klasę, żeby zobaczyć jej wagi i sterowanie.")
                            .font(.system(size: 15)).foregroundStyle(Palette.inkSoft)
                    }
                    .padding(.top, 4)
                    if store.loading && store.rooms.isEmpty {
                        ForEach(0..<4, id: \.self) { _ in SkeletonCard() }
                    }
                    LazyVStack(spacing: 12) {
                        ForEach(store.rooms) { room in
                            NavigationLink(value: room.id) {
                                RoomCard(room: room, now: ctx.date)
                            }
                            .buttonStyle(PressableStyle())
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 32)
            }
            .background(Palette.paper)
            .refreshable { await store.refresh() }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    private var header: some View {
        HStack {
            Wordmark(size: 24)
            Spacer()
            LiveBadge(live: store.live)
        }
        .padding(.top, 8)
    }

    private func hero(now: Date) -> some View {
        let w = store.schoolWeights
        return ZStack(alignment: .topLeading) {
            BlueprintGrid()
            BlueprintScale(low: w.low, high: w.high, tilt: store.schoolTilt)
                .padding(.horizontal, 8)
                .padding(.top, 34)
                .padding(.bottom, 6)
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("SZKOŁA NA ŻYWO").font(.mono(10, .medium)).tracking(1.4).foregroundStyle(.white.opacity(0.7))
                    HStack(alignment: .firstTextBaseline, spacing: 2) {
                        Text(store.averageBalance.map(String.init) ?? "–")
                            .font(.system(size: 34, weight: .regular)).monospacedDigit()
                            .contentTransition(.numericText())
                        Text("%").font(.system(size: 15)).opacity(0.7)
                    }
                    .foregroundStyle(.white)
                    Text("średnia równowaga").font(.system(size: 12)).foregroundStyle(.white.opacity(0.7))
                }
                Spacer()
                Text("\(store.rooms.count) KLAS").font(.mono(10)).tracking(1.4).foregroundStyle(.white.opacity(0.7))
            }
            .padding(16)
        }
        .frame(height: 290)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .animation(.smooth, value: store.averageBalance)
    }

    private func stats(now: Date) -> some View {
        HStack(spacing: 10) {
            StatTile(label: "Sale online", value: store.rooms.isEmpty ? "–" : "\(store.onlineCount)/\(store.rooms.count)")
            StatTile(label: "Na zewnątrz", value: store.weather.map { "\(Fmt.number($0.temperature, decimals: 1))°" } ?? "–")
            StatTile(label: "Wymaga uwagi", value: store.needsAttention?.room.name ?? "nic",
                     accent: store.needsAttention != nil ? Palette.high : nil)
        }
    }
}

struct RoomCard: View {
    let room: RoomSnapshot
    let now: Date

    var body: some View {
        let s = room.summary
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(room.room.name).font(.system(size: 19, weight: .medium)).foregroundStyle(Palette.ink)
                        OnlineLabel(online: room.isOnline(now: now), lastAt: room.reading?.createdAt, now: now)
                    }
                    Spacer()
                    BalanceNumber(balance: s.balance, size: 38)
                }
                StatusBars(status: s.status)
                HStack {
                    Text(s.outOfBalance.isEmpty ? (s.balance == nil ? "Brak odczytów" : "Wszystkie wagi w złotym środku") : s.problemsText)
                        .font(.system(size: 14))
                        .foregroundStyle(s.outOfBalance.isEmpty ? Palette.inkSoft : Palette.high)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                    Spacer(minLength: 8)
                    HStack(spacing: 4) {
                        Text("Otwórz")
                        Image(systemName: "arrow.right")
                    }
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(Palette.ink)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

struct StatTile: View {
    let label: String
    let value: String
    var accent: Color?
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.system(size: 12)).foregroundStyle(Palette.inkSoft).lineLimit(1)
            Text(value).font(.mono(17, .medium)).foregroundStyle(accent ?? Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.6)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Palette.line))
    }
}

struct LiveBadge: View {
    let live: Bool
    @State private var pulse = false
    var body: some View {
        HStack(spacing: 6) {
            Circle()
                .fill(live ? Palette.online : Palette.inkFaint)
                .frame(width: 7, height: 7)
                .overlay(Circle().stroke(Palette.online.opacity(live ? 0.5 : 0), lineWidth: 6).scaleEffect(pulse ? 1.6 : 0.6).opacity(pulse ? 0 : 1))
            Text(live ? "na żywo" : "co 15 s").font(.system(size: 12, weight: .medium)).foregroundStyle(Palette.inkSoft)
        }
        .padding(.horizontal, 10).padding(.vertical, 6)
        .background(Palette.card, in: Capsule())
        .overlay(Capsule().stroke(Palette.line))
        .onAppear { withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { pulse = true } }
    }
}

struct ErrorCard: View {
    let message: String
    var retry: (() -> Void)?
    var body: some View {
        Card(tint: Palette.highWash) {
            VStack(alignment: .leading, spacing: 8) {
                Label("Nie udało się pobrać danych", systemImage: "exclamationmark.triangle")
                    .font(.system(size: 15, weight: .semibold)).foregroundStyle(Palette.high)
                Text(message).font(.system(size: 14)).foregroundStyle(Palette.inkSoft)
                if let retry { Button("Spróbuj ponownie", action: retry).font(.system(size: 14, weight: .medium)) }
            }
        }
    }
}

struct SkeletonCard: View {
    @State private var on = false
    var body: some View {
        RoundedRectangle(cornerRadius: 16, style: .continuous)
            .fill(Palette.paperDeep)
            .frame(height: 132)
            .opacity(on ? 0.5 : 1)
            .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { on = true } }
    }
}

struct PressableStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.7), value: configuration.isPressed)
    }
}
