import Foundation
import Observation
import OSLog
import WidgetKit

let log = Logger(subsystem: "pl.freeschool.app", category: "store")

/// Stan całej szkoły w aplikacji: sale, stan elementów, ostatnie odczyty, dziennik i pogoda.
/// Dane przychodzą na żywo z Supabase Realtime, a co 15 s dociągamy całość na wypadek zerwania.
@MainActor
@Observable
final class SchoolStore {
    var rooms: [RoomSnapshot] = []
    var events: [RoomEvent] = []
    var weather: OutdoorWeather?
    var loading = false
    var error: String?
    var live = false
    var lastUpdated: Date?
    var path: [String] = []
    var selectedTab: Tab = .school

    enum Tab: Hashable { case school, alerts, settings }

    @ObservationIgnored private var api: SupabaseREST?
    @ObservationIgnored private var realtime: RealtimeClient?
    @ObservationIgnored private var poller: Task<Void, Never>?
    @ObservationIgnored private var lastWeather: Date?
    @ObservationIgnored private var widgetReload: Date = .distantPast

    init() {
        api = try? SupabaseREST.fromConfig()
        if api == nil { error = APIError.notConfigured.errorDescription }
    }

    func room(_ id: String) -> RoomSnapshot? { rooms.first { $0.id == id } }

    var averageBalance: Int? {
        let b = rooms.compactMap { $0.summary.balance }
        guard !b.isEmpty else { return nil }
        return Int((Double(b.reduce(0, +)) / Double(b.count)).rounded())
    }

    var onlineCount: Int { rooms.filter { $0.isOnline() }.count }

    /// Sala, która najbardziej potrzebuje uwagi (najniższy indeks poniżej 100)
    var needsAttention: RoomSnapshot? {
        rooms.filter { ($0.summary.balance ?? 100) < 100 }.min { ($0.summary.balance ?? 100) < ($1.summary.balance ?? 100) }
    }

    /// Przechył „całej szkoły” – średnia przechyłów sal z danymi
    var schoolTilt: Double {
        let t = rooms.filter { $0.reading != nil }.map { $0.summary.tilt }
        return t.isEmpty ? 0 : t.reduce(0, +) / Double(t.count)
    }

    var schoolWeights: (low: [Weight], high: [Weight]) {
        var low: [MetricKey: Double] = [:], high: [MetricKey: Double] = [:]
        for r in rooms {
            let s = r.summary
            for w in s.low { low[w.key] = max(low[w.key] ?? 0, w.severity) }
            for w in s.high { high[w.key] = max(high[w.key] ?? 0, w.severity) }
        }
        return (low.map { Weight(key: $0.key, severity: $0.value) }.sorted { $0.severity > $1.severity },
                high.map { Weight(key: $0.key, severity: $0.value) }.sorted { $0.severity > $1.severity })
    }

    // MARK: - Cykl życia

    func start() {
        guard let api else { return }
        log.info("start")
        if realtime == nil, let rt = RealtimeClient(base: api.base, key: api.key) {
            rt.onStatus = { [weak self] ok in self?.live = ok }
            rt.onChange = { [weak self] change in self?.apply(change) }
            realtime = rt
        }
        realtime?.start()
        guard poller == nil else { return }
        poller = Task { [weak self] in
            while !Task.isCancelled {
                await self?.refresh()
                try? await Task.sleep(for: .seconds(15))
            }
        }
    }

    func stop() {
        poller?.cancel()
        poller = nil
        realtime?.stop()
    }

    func refresh() async {
        guard let api else { return }
        if rooms.isEmpty { loading = true }
        defer { loading = false }
        let started = Date()
        do {
            async let school = api.school()
            async let ev = api.events(limit: 80)
            let (snapshots, events) = try await (school, ev)
            rooms = snapshots
            self.events = events
            Notifier.shared.roomNames = Dictionary(snapshots.map { ($0.id, $0.room.name) }, uniquingKeysWith: { a, _ in a })
            Notifier.shared.process(events)
            error = nil
            lastUpdated = .now
            reloadWidgetsIfNeeded()
            log.info("refresh: \(snapshots.count) sal, \(events.count) zdarzeń w \(Int(Date().timeIntervalSince(started) * 1000)) ms")
        } catch {
            log.error("refresh: \(error.localizedDescription)")
            if (error as? URLError)?.code != .cancelled { self.error = error.localizedDescription }
        }
        if lastWeather.map({ Date().timeIntervalSince($0) > 600 }) ?? true {
            if let w = try? await OutdoorWeather.fetch() { weather = w; lastWeather = .now }
        }
    }

    private func reloadWidgetsIfNeeded() {
        guard Date().timeIntervalSince(widgetReload) > 300 else { return }
        widgetReload = .now
        WidgetCenter.shared.reloadAllTimelines()
    }

    // MARK: - Realtime

    private func apply(_ c: RealtimeClient.Change) {
        let d = JSONDecoder.supabase
        switch c.table {
        case "readings":
            guard let r = try? d.decode(Reading.self, from: c.record), let i = rooms.firstIndex(where: { $0.id == r.roomId }) else { return }
            if rooms[i].reading.map({ $0.createdAt <= r.createdAt }) ?? true { rooms[i].reading = r }
            lastUpdated = .now
        case "room_state":
            guard let s = try? d.decode(RoomState.self, from: c.record), let i = rooms.firstIndex(where: { $0.id == s.roomId }) else { return }
            rooms[i].state = s
        case "settings":
            guard let s = try? d.decode(RoomSettings.self, from: c.record), let i = rooms.firstIndex(where: { $0.id == s.roomId }) else { return }
            rooms[i].settings = s
        case "events":
            guard let e = try? d.decode(RoomEvent.self, from: c.record) else { return }
            if !events.contains(where: { $0.id == e.id }) { events.insert(e, at: 0) }
            Notifier.shared.process([e])
        case "rooms":
            Task { await refresh() }
        default:
            break
        }
    }

    // MARK: - Sterowanie (przez API strony)

    func control(_ roomId: String, _ changes: [String: Any]) async throws {
        let state = try await ControlAPI.control(room: roomId, changes)
        if let i = rooms.firstIndex(where: { $0.id == roomId }) { rooms[i].state = state }
    }

    func setAutoMode(_ roomId: String, _ on: Bool) async throws {
        let s = try await ControlAPI.setAutoMode(room: roomId, on)
        if let i = rooms.firstIndex(where: { $0.id == roomId }) { rooms[i].settings = s }
    }

    /// Optymistyczna zmiana lokalnego stanu (cofamy przy błędzie)
    func patchState(_ roomId: String, _ change: (inout RoomState) -> Void) {
        guard let i = rooms.firstIndex(where: { $0.id == roomId }), var s = rooms[i].state else { return }
        change(&s)
        rooms[i].state = s
    }

    func history(_ roomId: String, hours: Int) async throws -> [HistoryPoint] {
        guard let api else { throw APIError.notConfigured }
        let bucket = hours <= 1 ? 30 : hours <= 6 ? 180 : 600
        return try await api.history(room: roomId, hours: hours, bucketSeconds: bucket)
    }

    func roomEvents(_ roomId: String) async throws -> [RoomEvent] {
        guard let api else { throw APIError.notConfigured }
        return try await api.events(room: roomId, limit: 30)
    }

    func openRoom(_ id: String) {
        selectedTab = .school
        path = [id]
    }
}
