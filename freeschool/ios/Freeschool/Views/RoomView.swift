import Charts
import SwiftUI

/// Panel sali – odpowiednik /dashboard po wybraniu klasy.
struct RoomView: View {
    let roomId: String
    @Environment(SchoolStore.self) private var store
    @State private var metric: MetricKey = .co2
    @State private var roomEvents: [RoomEvent] = []

    var body: some View {
        TimelineView(.periodic(from: .now, by: 5)) { ctx in
            if let room = store.room(roomId) {
                ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 14) {
                        OnlineLabel(online: room.isOnline(now: ctx.date), lastAt: room.reading?.createdAt, now: ctx.date)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        IndexCard(summary: room.summary)
                        scaleCard(room)
                        SignalsRow(room: room).id("signals")
                        ControlsCard(room: room).id("controls")
                        WeightsCard(room: room, selected: $metric).id("weights")
                        HistoryCard(roomId: roomId, metric: $metric, settings: room.settings).id("history")
                        EventsCard(events: mergedEvents).id("log")
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 32)
                }
                .task {
                    // zrzuty ekranu: -fsScroll controls|weights|history|log
                    if let anchor = UserDefaults.standard.string(forKey: "fsScroll") {
                        try? await Task.sleep(for: .milliseconds(600))
                        proxy.scrollTo(anchor, anchor: .top)
                    }
                }
                }
                .background(Palette.paper)
                .navigationTitle(room.room.name)
                .navigationBarTitleDisplayMode(.large)
                .refreshable {
                    await store.refresh()
                    await loadEvents()
                }
            } else {
                ContentUnavailableView("Nie ma takiej klasy", systemImage: "questionmark.square.dashed")
            }
        }
        .task(id: roomId) { await loadEvents() }
        .onChange(of: store.events.first?.id) { _, _ in Task { await loadEvents() } }
    }

    private var mergedEvents: [RoomEvent] {
        let live = store.events.filter { $0.roomId == roomId }
        let ids = Set(live.map(\.id))
        return (live + roomEvents.filter { !ids.contains($0.id) }).sorted { $0.id > $1.id }.prefix(20).map { $0 }
    }

    private func loadEvents() async {
        if let e = try? await store.roomEvents(roomId) { roomEvents = e }
    }

    private func scaleCard(_ room: RoomSnapshot) -> some View {
        let s = room.summary
        return BlueprintScale(low: s.low, high: s.high, tilt: s.tilt)
            .padding(.horizontal, 6).padding(.vertical, 10)
            .background(BlueprintGrid())
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

// MARK: - Indeks równowagi

struct IndexCard: View {
    let summary: RoomSummary
    var body: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                Eyebrow(text: "Indeks równowagi")
                BalanceNumber(balance: summary.balance, size: 64)
                    .animation(.smooth, value: summary.balance)
                Text(headline).font(.system(size: 20, weight: .medium)).tracking(-0.3)
                Text(summary.known == 0 ? "Czekam na pierwszy odczyt z ESP32." : "\(summary.okCount) z \(summary.known) wag w złotym środku.")
                    .font(.system(size: 14)).foregroundStyle(Palette.inkSoft)
                if !summary.outOfBalance.isEmpty {
                    FlowChips(keys: summary.outOfBalance, status: summary.status)
                }
                StatusBars(status: summary.status, height: 6).padding(.top, 4)
                HStack(spacing: 12) {
                    legend(Palette.low, "za mało"); legend(Palette.gold, "złoty środek"); legend(Palette.high, "za dużo")
                }
            }
        }
    }

    private var headline: String {
        let n = summary.outOfBalance.count
        if summary.known == 0 { return "Brak danych" }
        if n == 0 { return "Wszystko w złotym środku" }
        if n == 1 { return "1 waga poza normą" }
        return n < 5 ? "\(n) wagi poza normą" : "\(n) wag poza normą"
    }

    private func legend(_ c: Color, _ t: String) -> some View {
        HStack(spacing: 5) { Circle().fill(c).frame(width: 6, height: 6); Text(t) }
            .font(.system(size: 11)).foregroundStyle(Palette.inkFaint)
    }
}

struct FlowChips: View {
    let keys: [MetricKey]
    let status: [MetricKey: Status]
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) { chips }
            VStack(alignment: .leading, spacing: 6) { chips }
        }
    }
    @ViewBuilder private var chips: some View {
        ForEach(keys) { k in
            let s = status[k]
            Text("\(k.meta.label) · \(k.statusText(s).lowercased())")
                .font(.system(size: 13))
                .foregroundStyle(s == .low ? Palette.low : Palette.high)
                .padding(.horizontal, 10).padding(.vertical, 5)
                .background(s == .low ? Palette.lowWash : Palette.highWash, in: RoundedRectangle(cornerRadius: 7))
                .overlay(RoundedRectangle(cornerRadius: 7).stroke(s == .low ? Palette.lowSoft : Palette.highSoft))
        }
    }
}

// MARK: - Sygnały

struct SignalsRow: View {
    let room: RoomSnapshot
    var body: some View {
        let s = room.summary
        HStack(spacing: 10) {
            tile("cup.and.saucer", "Przerwa", room.state?.breakSignal == true ? "Czas na przerwę" : "Praca",
                 room.state?.breakSignal == true ? Palette.goldDeep : Palette.ink)
            tile("figure.stand", "Postawa", postureText, room.state?.posture == .ok || room.state?.posture == nil ? Palette.ink : Palette.high)
            VStack(alignment: .leading, spacing: 6) {
                Label("LED", systemImage: "lightbulb").font(.system(size: 12)).foregroundStyle(Palette.inkFaint)
                HStack(spacing: 6) {
                    Circle().fill(Palette.led(s.led)).frame(width: 10, height: 10)
                        .shadow(color: Palette.led(s.led).opacity(0.6), radius: 4)
                    Text(s.led == .green ? "Zielony" : s.led == .yellow ? "Żółty" : "Czerwony").font(.system(size: 14, weight: .semibold))
                }
            }
            .modifier(TileStyle())
        }
    }

    private var postureText: String {
        switch room.state?.posture {
        case .low: return "Garbienie"
        case .high: return "Odchylenie"
        case .ok: return "Dobra"
        case nil: return "–"
        }
    }

    private func tile(_ icon: String, _ label: String, _ value: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(label, systemImage: icon).font(.system(size: 12)).foregroundStyle(Palette.inkFaint)
            Text(value).font(.system(size: 14, weight: .semibold)).foregroundStyle(color).lineLimit(2).minimumScaleFactor(0.8)
        }
        .modifier(TileStyle())
    }
}

struct TileStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(12)
            .frame(maxWidth: .infinity, minHeight: 64, alignment: .topLeading)
            .background(Palette.paperDeep.opacity(0.6), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Palette.line))
    }
}

// MARK: - Wagi

struct WeightsCard: View {
    let room: RoomSnapshot
    @Binding var selected: MetricKey

    var body: some View {
        let s = room.summary
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Wagi").font(.system(size: 18, weight: .semibold))
                Spacer()
                Text("Dotknij wagę → historia").font(.system(size: 12)).foregroundStyle(Palette.inkFaint)
            }
            .padding(16)
            Divider().overlay(Palette.line)
            ForEach(MetricKey.allCases) { k in
                MetricRow(key: k, value: room.reading?.value(k), range: room.settings.range(k), status: s.status[k], selected: selected == k)
                    .contentShape(Rectangle())
                    .onTapGesture {
                        withAnimation(.snappy) { selected = k }
                        UISelectionFeedbackGenerator().selectionChanged()
                    }
                if k != MetricKey.allCases.last { Divider().overlay(Palette.line) }
            }
        }
        .background(Palette.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.line))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

struct MetricRow: View {
    let key: MetricKey
    let value: Double?
    let range: ClosedRange<Double>
    let status: Status?
    let selected: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                Image(systemName: key.meta.symbol)
                    .font(.system(size: 14))
                    .foregroundStyle(Palette.inkSoft)
                    .frame(width: 32, height: 32)
                    .background(Palette.card, in: RoundedRectangle(cornerRadius: 8))
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(Palette.line))
                VStack(alignment: .leading, spacing: 4) {
                    Text(key.meta.label).font(.system(size: 16, weight: .medium)).lineLimit(1)
                    StatusPill(key: key, status: status, compact: true)
                }
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 4) {
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text(key.formatNumber(value)).font(.system(size: 22, weight: .medium)).monospacedDigit()
                            .contentTransition(.numericText())
                        Text(key.meta.unit).font(.system(size: 12)).foregroundStyle(Palette.inkFaint)
                    }
                    Text(key.rangeText(min: range.lowerBound, max: range.upperBound))
                        .font(.mono(11)).foregroundStyle(Palette.inkFaint)
                }
            }
            RangeBar(key: key, value: value, range: range, status: status)
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .background(selected ? Palette.paperDeep.opacity(0.7) : Palette.wash(status))
        .overlay(alignment: .leading) {
            if selected { Rectangle().fill(Palette.ink).frame(width: 3) }
        }
        .animation(.smooth, value: value)
        .accessibilityElement(children: .combine)
    }
}

/// Pasek: cała skala, złoty odcinek = złoty środek, znacznik = bieżąca wartość.
struct RangeBar: View {
    let key: MetricKey
    let value: Double?
    let range: ClosedRange<Double>
    let status: Status?

    var body: some View {
        GeometryReader { geo in
            let x = Self.position(scale: key.meta.scale, width: geo.size.width)
            ZStack(alignment: .leading) {
                Capsule().fill(Palette.paperDeep).frame(height: 6)
                Capsule().fill(Palette.gold)
                    .frame(width: max(4, x(range.upperBound) - x(range.lowerBound)), height: 6)
                    .offset(x: x(range.lowerBound))
                if let v = value {
                    RoundedRectangle(cornerRadius: 2)
                        .fill(status == .ok ? Palette.ink : Palette.status(status))
                        .frame(width: 4, height: 16)
                        .offset(x: x(v) - 2)
                }
            }
            .frame(height: 16)
        }
        .frame(height: 16)
    }

    static func position(scale: ClosedRange<Double>, width: CGFloat) -> (Double) -> CGFloat {
        let span = max(1e-6, scale.upperBound - scale.lowerBound)
        return { v in CGFloat((min(max(v, scale.lowerBound), scale.upperBound) - scale.lowerBound) / span) * width }
    }
}

// MARK: - Historia

struct HistoryCard: View {
    let roomId: String
    @Binding var metric: MetricKey
    let settings: RoomSettings
    @Environment(SchoolStore.self) private var store
    @State private var hours = 1
    @State private var points: [HistoryPoint] = []
    @State private var loading = false

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text("Historia").font(.system(size: 18, weight: .semibold))
                    Spacer()
                    Picker("Zakres", selection: $hours) {
                        Text("1 h").tag(1); Text("6 h").tag(6); Text("24 h").tag(24)
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 160)
                }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(MetricKey.allCases) { k in
                            Button { withAnimation(.snappy) { metric = k } } label: {
                                Text(k.meta.label)
                                    .font(.system(size: 13, weight: metric == k ? .semibold : .regular))
                                    .padding(.horizontal, 10).padding(.vertical, 6)
                                    .background(metric == k ? Palette.paperDeep : .clear, in: RoundedRectangle(cornerRadius: 8))
                                    .foregroundStyle(metric == k ? Palette.ink : Palette.inkSoft)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                chart.frame(height: 210)
            }
        }
        .task(id: "\(roomId)-\(hours)") { await load() }
        .onChange(of: store.lastUpdated) { _, _ in Task { await load(quiet: true) } }
    }

    private var series: [(Date, Double)] { points.compactMap { p in p.values[metric].map { (p.bucket, $0) } } }

    @ViewBuilder private var chart: some View {
        let data = series
        let r = settings.range(metric)
        if data.isEmpty {
            ZStack {
                if loading { ProgressView() } else {
                    Text("Brak odczytów „\(metric.meta.label)” w ostatnich \(hours) h.")
                        .font(.system(size: 13)).foregroundStyle(Palette.inkFaint).multilineTextAlignment(.center)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else {
            let lo = min(data.map(\.1).min() ?? r.lowerBound, metric.meta.low == nil ? data.map(\.1).min() ?? 0 : r.lowerBound)
            let hi = max(data.map(\.1).max() ?? r.upperBound, r.upperBound)
            let pad = max(1, (hi - lo) * 0.12)
            Chart {
                RectangleMark(
                    xStart: .value("od", data.first!.0), xEnd: .value("do", data.last!.0),
                    yStart: .value("min", metric.meta.low == nil ? lo - pad : r.lowerBound), yEnd: .value("max", r.upperBound)
                )
                .foregroundStyle(Palette.goldWash)
                RuleMark(y: .value("max", r.upperBound))
                    .foregroundStyle(Palette.gold.opacity(0.7)).lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                if metric.meta.low != nil {
                    RuleMark(y: .value("min", r.lowerBound))
                        .foregroundStyle(Palette.gold.opacity(0.7)).lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                }
                ForEach(data, id: \.0) { d in
                    AreaMark(x: .value("czas", d.0), yStart: .value("min", lo - pad), yEnd: .value(metric.meta.label, d.1))
                        .foregroundStyle(LinearGradient(colors: [Palette.ink.opacity(0.12), Palette.ink.opacity(0)], startPoint: .top, endPoint: .bottom))
                        .interpolationMethod(.monotone)
                    LineMark(x: .value("czas", d.0), y: .value(metric.meta.label, d.1))
                        .foregroundStyle(Palette.ink)
                        .lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round))
                        .interpolationMethod(.monotone)
                }
                if let last = data.last {
                    PointMark(x: .value("czas", last.0), y: .value(metric.meta.label, last.1))
                        .foregroundStyle(Palette.status(metric.classify(last.1, min: r.lowerBound, max: r.upperBound)))
                        .symbolSize(60)
                }
            }
            .chartYScale(domain: (lo - pad)...(hi + pad))
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisGridLine().foregroundStyle(Palette.line)
                    AxisValueLabel(format: .dateTime.hour(.twoDigits(amPM: .omitted)).minute(), centered: false)
                        .font(.mono(10)).foregroundStyle(Palette.inkFaint)
                }
            }
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 4)) { v in
                    AxisGridLine().foregroundStyle(Palette.line)
                    AxisValueLabel { if let d = v.as(Double.self) { Text(metric.formatNumber(d)).font(.mono(10)).foregroundStyle(Palette.inkFaint) } }
                }
            }
            .animation(.smooth, value: metric)
        }
    }

    private func load(quiet: Bool = false) async {
        if !quiet { loading = true }
        defer { loading = false }
        if let p = try? await store.history(roomId, hours: hours) { points = p }
    }
}

// MARK: - Dziennik

struct EventsCard: View {
    let events: [RoomEvent]
    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text("Dziennik zdarzeń").font(.system(size: 18, weight: .semibold))
                    Spacer()
                    Text("ostatnie \(events.count)").font(.system(size: 12)).foregroundStyle(Palette.inkFaint)
                }
                .padding(.bottom, 6)
                if events.isEmpty {
                    Text("Na razie cisza – zdarzenia pojawią się tutaj.").font(.system(size: 14)).foregroundStyle(Palette.inkFaint)
                }
                ForEach(events) { e in
                    EventRow(event: e)
                    if e.id != events.last?.id { Divider().overlay(Palette.line) }
                }
            }
        }
    }
}

struct EventRow: View {
    let event: RoomEvent
    var roomName: String?

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            icon
            VStack(alignment: .leading, spacing: 3) {
                if let roomName {
                    Text(roomName).font(.system(size: 12, weight: .semibold)).foregroundStyle(Palette.inkSoft)
                }
                Text(event.message).font(.system(size: 15)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                if event.isAlert, let advice = event.advice {
                    Text(advice).font(.system(size: 13)).foregroundStyle(Palette.inkSoft).fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: 6) {
                    Text(Fmt.relative(event.createdAt))
                    if event.notified { Text("· Slack") }
                }
                .font(.system(size: 12)).foregroundStyle(Palette.inkFaint)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 8)
    }

    private var icon: some View {
        let (sym, fg, bg): (String, Color, Color) = switch event.kind {
        case "low": ("arrow.down", Palette.low, Palette.lowSoft)
        case "high": ("arrow.up", Palette.high, Palette.highSoft)
        case "action": ("slider.horizontal.3", Palette.goldDeep, Palette.goldSoft)
        default: ("info", Palette.inkSoft, Palette.paperDeep)
        }
        return Image(systemName: sym)
            .font(.system(size: 12, weight: .semibold))
            .foregroundStyle(fg)
            .frame(width: 28, height: 28)
            .background(bg, in: Circle())
    }
}
