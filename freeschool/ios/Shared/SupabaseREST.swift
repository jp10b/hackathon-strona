import Foundation

enum APIError: LocalizedError {
    case notConfigured
    case http(Int, String)

    var errorDescription: String? {
        switch self {
        case .notConfigured: return "Brak konfiguracji Supabase – uruchom ios/scripts/configure.sh i zbuduj aplikację ponownie."
        case .http(let code, let msg): return msg.isEmpty ? "Błąd serwera (\(code))" : msg
        }
    }
}

/// Odczyt z Supabase (PostgREST) kluczem publicznym. Zapisy idą przez API strony (ControlAPI).
struct SupabaseREST {
    let base: URL
    let key: String
    var session: URLSession = .shared

    static func fromConfig() throws -> SupabaseREST {
        guard let url = AppConfig.supabaseURL, !AppConfig.supabaseKey.isEmpty else { throw APIError.notConfigured }
        return SupabaseREST(base: url, key: AppConfig.supabaseKey)
    }

    private func request(_ path: String, query: [URLQueryItem] = []) -> URLRequest {
        var comps = URLComponents(url: base.appendingPathComponent("rest/v1/\(path)"), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { comps.queryItems = query }
        var req = URLRequest(url: comps.url!)
        req.setValue(key, forHTTPHeaderField: "apikey")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 15
        return req
    }

    private func send<T: Decodable>(_ req: URLRequest) async throws -> T {
        let (data, res) = try await session.data(for: req)
        let code = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String
            throw APIError.http(code, msg ?? "")
        }
        return try JSONDecoder.supabase.decode(T.self, from: data)
    }

    func select<T: Decodable>(_ table: String, _ query: [String: String]) async throws -> [T] {
        try await send(request(table, query: query.map { URLQueryItem(name: $0.key, value: $0.value) }))
    }

    func rpc<T: Decodable>(_ fn: String, _ body: [String: Any]) async throws -> T {
        var req = request("rpc/\(fn)")
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        return try await send(req)
    }

    // MARK: - Zapytania używane przez aplikację i widżet

    func rooms() async throws -> [Room] { try await select("rooms", ["select": "id,name", "order": "name"]) }
    func settings() async throws -> [RoomSettings] { try await select("settings", ["select": "*"]) }
    func states() async throws -> [RoomState] { try await select("room_state", ["select": "*"]) }

    func latestReading(room: String) async throws -> Reading? {
        let rows: [Reading] = try await select("readings", [
            "select": "*", "room_id": "eq.\(room)", "order": "created_at.desc", "limit": "1",
        ])
        return rows.first
    }

    func events(room: String? = nil, since: Date? = nil, onlyAlerts: Bool = false, limit: Int = 50) async throws -> [RoomEvent] {
        var q = ["select": "*", "order": "created_at.desc", "limit": "\(limit)"]
        if let room { q["room_id"] = "eq.\(room)" }
        if let since { q["created_at"] = "gt.\(PGDate.string(since))" }
        if onlyAlerts { q["kind"] = "in.(low,high)" }
        return try await select("events", q)
    }

    /// Zdarzenia nowsze niż podany id (id rośnie z każdym zdarzeniem) – do powiadomień
    func events(afterId: Int, limit: Int = 50) async throws -> [RoomEvent] {
        try await select("events", ["select": "*", "id": "gt.\(afterId)", "order": "id.asc", "limit": "\(limit)"])
    }

    func lastEventId() async throws -> Int {
        let rows: [RoomEvent] = try await select("events", ["select": "*", "order": "id.desc", "limit": "1"])
        return rows.first?.id ?? 0
    }

    func history(room: String, hours: Int, bucketSeconds: Int) async throws -> [HistoryPoint] {
        try await rpc("room_history", [
            "p_room": room,
            "p_from": PGDate.string(Date().addingTimeInterval(TimeInterval(-hours * 3600))),
            "p_bucket_seconds": bucketSeconds,
        ])
    }

    /// Cała szkoła: sale + progi + stan + ostatni odczyt każdej sali.
    func school() async throws -> [RoomSnapshot] {
        async let r = rooms()
        async let s = settings()
        async let st = states()
        let (rooms, settings, states) = try await (r, s, st)
        let readings = try await withThrowingTaskGroup(of: (String, Reading?).self) { group in
            for room in rooms { group.addTask { (room.id, try await latestReading(room: room.id)) } }
            var out: [String: Reading] = [:]
            for try await (id, reading) in group { if let reading { out[id] = reading } }
            return out
        }
        let sMap = Dictionary(settings.map { ($0.roomId, $0) }, uniquingKeysWith: { a, _ in a })
        let stMap = Dictionary(states.map { ($0.roomId, $0) }, uniquingKeysWith: { a, _ in a })
        return rooms.map {
            RoomSnapshot(room: $0, settings: sMap[$0.id] ?? .fallback($0.id), state: stMap[$0.id], reading: readings[$0.id])
        }
    }
}
