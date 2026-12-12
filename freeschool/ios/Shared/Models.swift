import Foundation

struct Room: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
}

/// Progi złotego środka i tryb pracy sali (tabela settings).
struct RoomSettings: Decodable, Hashable {
    let roomId: String
    var ranges: [MetricKey: ClosedRange<Double>]
    var autoMode: Bool
    var overrideMinutes: Int

    func range(_ key: MetricKey) -> ClosedRange<Double> { ranges[key] ?? key.meta.scale }

    static func fallback(_ roomId: String) -> RoomSettings {
        let d: [MetricKey: ClosedRange<Double>] = [
            .temperature: 20...24, .humidity: 40...60, .co2: 0...1000, .noise_db: 0...65,
            .lux: 300...1000, .motion_level: 10...70, .distance_cm: 30...60, .occupancy: 1...30,
        ]
        return RoomSettings(roomId: roomId, ranges: d, autoMode: true, overrideMinutes: 30)
    }

    init(roomId: String, ranges: [MetricKey: ClosedRange<Double>], autoMode: Bool, overrideMinutes: Int) {
        self.roomId = roomId; self.ranges = ranges; self.autoMode = autoMode; self.overrideMinutes = overrideMinutes
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: AnyKey.self)
        roomId = try c.decode(String.self, forKey: AnyKey("room_id"))
        autoMode = (try? c.decode(Bool.self, forKey: AnyKey("auto_mode"))) ?? true
        overrideMinutes = (try? c.decode(Int.self, forKey: AnyKey("override_minutes"))) ?? 30
        var r: [MetricKey: ClosedRange<Double>] = [:]
        for k in MetricKey.allCases {
            if let lo = try? c.decode(Double.self, forKey: AnyKey("\(k.rawValue)_min")),
               let hi = try? c.decode(Double.self, forKey: AnyKey("\(k.rawValue)_max")), lo <= hi {
                r[k] = lo...hi
            }
        }
        ranges = r
    }
}

/// Docelowy stan elementów wykonawczych (tabela room_state).
struct RoomState: Decodable, Hashable {
    let roomId: String
    var windowOpen: Bool
    var heatingOn: Bool
    var blindsPct: Int
    var fanOn: Bool
    var breakSignal: Bool
    var posture: Status?
    var overrideUntil: Date?

    enum CodingKeys: String, CodingKey {
        case roomId = "room_id", windowOpen = "window_open", heatingOn = "heating_on", blindsPct = "blinds_pct"
        case fanOn = "fan_on", breakSignal = "break_signal", posture, overrideUntil = "override_until"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        roomId = try c.decode(String.self, forKey: .roomId)
        windowOpen = (try? c.decode(Bool.self, forKey: .windowOpen)) ?? false
        heatingOn = (try? c.decode(Bool.self, forKey: .heatingOn)) ?? false
        blindsPct = (try? c.decode(Int.self, forKey: .blindsPct)) ?? 0
        fanOn = (try? c.decode(Bool.self, forKey: .fanOn)) ?? false
        breakSignal = (try? c.decode(Bool.self, forKey: .breakSignal)) ?? false
        posture = try? c.decodeIfPresent(Status.self, forKey: .posture)
        overrideUntil = try? c.decodeIfPresent(Date.self, forKey: .overrideUntil)
    }

    func isManual(_ settings: RoomSettings, now: Date = .now) -> Bool {
        if !settings.autoMode { return true }
        if let until = overrideUntil { return now < until }
        return false
    }
}

/// Odczyt z ESP32 (tabela readings).
struct Reading: Decodable, Hashable {
    let roomId: String
    let createdAt: Date
    var values: [MetricKey: Double]

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: AnyKey.self)
        roomId = try c.decode(String.self, forKey: AnyKey("room_id"))
        createdAt = try c.decode(Date.self, forKey: AnyKey("created_at"))
        var v: [MetricKey: Double] = [:]
        for k in MetricKey.allCases {
            if let x = try? c.decodeIfPresent(Double.self, forKey: AnyKey(k.rawValue)) { v[k] = x }
        }
        values = v
    }

    func value(_ k: MetricKey) -> Double? { values[k] }
}

/// Zdarzenie z dziennika (tabela events): alert (low/high), działanie automatu (action) albo info.
struct RoomEvent: Decodable, Identifiable, Hashable {
    let id: Int
    let roomId: String
    let createdAt: Date
    let metric: String?
    let kind: String
    let message: String
    let value: Double?
    let notified: Bool

    enum CodingKeys: String, CodingKey {
        case id, roomId = "room_id", createdAt = "created_at", metric, kind, message, value, notified
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(Int.self, forKey: .id)
        roomId = try c.decode(String.self, forKey: .roomId)
        createdAt = try c.decode(Date.self, forKey: .createdAt)
        metric = try? c.decodeIfPresent(String.self, forKey: .metric)
        kind = try c.decode(String.self, forKey: .kind)
        message = try c.decode(String.self, forKey: .message)
        value = try? c.decodeIfPresent(Double.self, forKey: .value)
        notified = (try? c.decode(Bool.self, forKey: .notified)) ?? false
    }

    var isAlert: Bool { kind == "low" || kind == "high" }
    var metricKey: MetricKey? { metric.flatMap(MetricKey.init(rawValue:)) }
    var status: Status? { Status(rawValue: kind) }
    var advice: String? {
        guard let k = metricKey, let s = status, s != .ok else { return nil }
        return k.advice(s)
    }
}

/// Punkt historii z RPC room_history (średnie w kubełkach czasu).
struct HistoryPoint: Decodable, Identifiable, Hashable {
    let bucket: Date
    var values: [MetricKey: Double]
    var id: Date { bucket }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: AnyKey.self)
        bucket = try c.decode(Date.self, forKey: AnyKey("bucket"))
        var v: [MetricKey: Double] = [:]
        for k in MetricKey.allCases {
            if let x = try? c.decodeIfPresent(Double.self, forKey: AnyKey(k.rawValue)) { v[k] = x }
        }
        values = v
    }
}

struct AnyKey: CodingKey {
    let stringValue: String
    var intValue: Int? { nil }
    init(_ s: String) { stringValue = s }
    init?(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
}

/// Postgres zwraca daty z 0–6 cyframi ułamka sekund i strefą „+00:00”.
enum PGDate {
    private static let plain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    static func parse(_ s: String) -> Date? {
        var base = s
        var fraction = 0.0
        if let dot = s.firstIndex(of: ".") {
            let rest = s[s.index(after: dot)...]
            let digits = rest.prefix { $0.isNumber }
            fraction = Double("0." + digits) ?? 0
            base = String(s[..<dot]) + String(rest.dropFirst(digits.count))
        }
        if !base.contains("Z") && !base.contains("+") && base.filter({ $0 == "-" }).count < 3 { base += "Z" }
        guard let d = plain.date(from: base) else { return nil }
        return d.addingTimeInterval(fraction)
    }

    static func string(_ d: Date) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: d)
    }
}

extension JSONDecoder {
    static let supabase: JSONDecoder = {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .custom { decoder in
            let c = try decoder.singleValueContainer()
            let s = try c.decode(String.self)
            guard let date = PGDate.parse(s) else {
                throw DecodingError.dataCorruptedError(in: c, debugDescription: "Zła data: \(s)")
            }
            return date
        }
        return d
    }()
}
