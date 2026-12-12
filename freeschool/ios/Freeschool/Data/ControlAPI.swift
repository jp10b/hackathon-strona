import Foundation

/// Sterowanie przez API strony (Next.js). Zapisy idą przez serwer z kluczem secret – nigdy z telefonu.
struct ControlAPI {
    static let urlKey = "apiURL"

    static var baseURLString: String {
        let custom = UserDefaults.standard.string(forKey: urlKey)?.trimmingCharacters(in: .whitespaces) ?? ""
        return custom.isEmpty ? AppConfig.defaultApiURL : custom
    }

    static var baseURL: URL? {
        var s = baseURLString
        while s.hasSuffix("/") { s.removeLast() }
        return URL(string: s)
    }

    private static func call<T: Decodable>(_ path: String, method: String = "POST", body: [String: Any]? = nil) async throws -> T {
        guard let base = baseURL else { throw APIError.http(0, "Ustaw adres panelu w Ustawieniach") }
        var req = URLRequest(url: base.appendingPathComponent(path))
        req.httpMethod = method
        req.timeoutInterval = 10
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let data: Data
        let res: URLResponse
        do {
            (data, res) = try await URLSession.shared.data(for: req)
        } catch {
            throw APIError.http(0, "Panel \(base.host ?? "") nie odpowiada. Telefon i komputer muszą być w tej samej sieci (albo ustaw adres z Vercela).")
        }
        let code = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            if code == 401 { throw APIError.http(401, "Zaloguj się do panelu w Ustawieniach") }
            throw APIError.http(code, msg ?? "")
        }
        return try JSONDecoder.supabase.decode(T.self, from: data)
    }

    private struct StateResponse: Decodable { let state: RoomState }
    private struct SettingsResponse: Decodable { let settings: RoomSettings }
    private struct OK: Decodable { let ok: Bool }

    /// Ręczne sterowanie: window_open, heating_on, fan_on, blinds_pct albo resume_auto
    static func control(room: String, _ changes: [String: Any]) async throws -> RoomState {
        var body = changes
        body["room_id"] = room
        let r: StateResponse = try await call("api/control", body: body)
        return r.state
    }

    static func setAutoMode(room: String, _ on: Bool) async throws -> RoomSettings {
        let r: SettingsResponse = try await call("api/settings", method: "PUT", body: ["room_id": room, "auto_mode": on])
        return r.settings
    }

    static func login(password: String) async throws {
        let _: OK = try await call("api/login", body: ["password": password])
    }

    static func health() async throws {
        let _: OK = try await call("api/health", method: "GET")
    }
}
