import Foundation

/// Odważnik na szalce: metryka poza złotym środkiem + jak bardzo (0–1). Port src/lib/summary.ts.
struct Weight: Hashable, Identifiable {
    let key: MetricKey
    let severity: Double
    var id: MetricKey { key }
}

enum Led: String { case green, yellow, red }

struct RoomSummary: Hashable {
    let status: [MetricKey: Status]
    let low: [Weight]
    let high: [Weight]
    /// 0–100; nil, gdy brak danych
    let balance: Int?
    let led: Led

    var outOfBalance: [MetricKey] { MetricKey.allCases.filter { status[$0] == .low || status[$0] == .high } }
    var known: Int { status.count }
    var okCount: Int { status.values.filter { $0 == .ok }.count }

    /// Przechył wagi w stopniach: + w stronę „za dużo”, − w stronę „za mało” (jak tiltFor na stronie)
    var tilt: Double {
        func sum(_ ws: [Weight]) -> Double { ws.reduce(0) { $0 + 0.6 + 0.4 * $1.severity } }
        return max(-20, min(20, (sum(high) - sum(low)) * 7))
    }

    /// „Temperatura: za zimno · Zatłoczenie sali: tłok”
    var problemsText: String {
        outOfBalance.map { "\($0.meta.label): \($0.statusText(status[$0]).lowercased())" }.joined(separator: " · ")
    }

    static func make(_ reading: Reading?, _ settings: RoomSettings) -> RoomSummary {
        var status: [MetricKey: Status] = [:]
        for k in MetricKey.allCases {
            let r = settings.range(k)
            if let s = k.classify(reading?.value(k), min: r.lowerBound, max: r.upperBound) { status[k] = s }
        }
        func weights(_ side: Status) -> [Weight] {
            MetricKey.allCases.filter { status[$0] == side }.map { k in
                let r = settings.range(k)
                let span = max(1e-6, r.upperBound - r.lowerBound)
                let v = reading?.value(k) ?? 0
                let dist = side == .low ? r.lowerBound - v : v - r.upperBound
                return Weight(key: k, severity: max(0, min(1, dist / span)))
            }
        }
        let known = status.count
        let ok = status.values.filter { $0 == .ok }.count
        let bad = known - ok
        return RoomSummary(
            status: status,
            low: weights(.low),
            high: weights(.high),
            balance: known == 0 ? nil : Int((Double(ok) / Double(known) * 100).rounded()),
            led: bad == 0 ? .green : bad == 1 ? .yellow : .red
        )
    }
}

/// Wszystko o jednej sali w jednym miejscu.
struct RoomSnapshot: Identifiable, Hashable {
    let room: Room
    var settings: RoomSettings
    var state: RoomState?
    var reading: Reading?
    var id: String { room.id }
    var summary: RoomSummary { .make(reading, settings) }

    /// Online = odczyt z ostatniej minuty (jak na stronie)
    func isOnline(now: Date = .now) -> Bool {
        guard let r = reading else { return false }
        return now.timeIntervalSince(r.createdAt) < 60
    }
}
