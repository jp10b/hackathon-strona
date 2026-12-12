import Foundation

/// Minimalny klient Supabase Realtime (protokół Phoenix 1.0) na URLSessionWebSocketTask.
/// Subskrybuje zmiany w tabelach szkoły; przy zerwaniu łączy się ponownie z narastającym odstępem.
final class RealtimeClient: NSObject, @unchecked Sendable {
    struct Change {
        let table: String
        let type: String
        let record: Data
    }

    var onChange: (@MainActor (Change) -> Void)?
    var onStatus: (@MainActor (Bool) -> Void)?

    private let url: URL
    private var task: URLSessionWebSocketTask?
    private var heartbeat: Timer?
    private var ref = 0
    private var retry = 0
    private var stopped = true
    private let queue = DispatchQueue(label: "pl.freeschool.realtime")

    init?(base: URL, key: String) {
        guard var comps = URLComponents(url: base.appendingPathComponent("realtime/v1/websocket"), resolvingAgainstBaseURL: false) else { return nil }
        comps.scheme = comps.scheme == "http" ? "ws" : "wss"
        comps.queryItems = [URLQueryItem(name: "apikey", value: key), URLQueryItem(name: "vsn", value: "1.0.0")]
        guard let u = comps.url else { return nil }
        url = u
    }

    func start() {
        queue.async { [self] in
            guard stopped else { return }
            stopped = false
            connect()
        }
    }

    func stop() {
        queue.async { [self] in
            stopped = true
            DispatchQueue.main.async { self.heartbeat?.invalidate(); self.heartbeat = nil }
            task?.cancel(with: .goingAway, reason: nil)
            task = nil
            report(false)
        }
    }

    private func nextRef() -> String { ref += 1; return String(ref) }

    private func connect() {
        let t = URLSession.shared.webSocketTask(with: url)
        task = t
        t.resume()
        let tables: [(String, String)] = [
            ("readings", "INSERT"), ("room_state", "*"), ("events", "INSERT"), ("settings", "*"), ("rooms", "*"),
        ]
        let join: [String: Any] = [
            "topic": "realtime:freeschool-ios",
            "event": "phx_join",
            "ref": nextRef(),
            "join_ref": "1",
            "payload": [
                "config": [
                    "broadcast": ["self": false],
                    "presence": ["key": ""],
                    "private": false,
                    "postgres_changes": tables.map { ["event": $0.1, "schema": "public", "table": $0.0] },
                ],
            ],
        ]
        send(join)
        receive(t)
        DispatchQueue.main.async { [weak self] in
            self?.heartbeat?.invalidate()
            self?.heartbeat = Timer.scheduledTimer(withTimeInterval: 25, repeats: true) { _ in
                self?.queue.async {
                    guard let self else { return }
                    self.send(["topic": "phoenix", "event": "heartbeat", "payload": [:] as [String: Any], "ref": self.nextRef()])
                }
            }
        }
    }

    private func send(_ obj: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: data, encoding: .utf8) else { return }
        task?.send(.string(s)) { _ in }
    }

    private func receive(_ t: URLSessionWebSocketTask) {
        t.receive { [weak self] result in
            guard let self else { return }
            self.queue.async {
                guard t === self.task else { return }
                switch result {
                case .failure:
                    self.reconnect()
                case .success(let msg):
                    var data: Data?
                    switch msg {
                    case .string(let s): data = s.data(using: .utf8)
                    case .data(let d): data = d
                    @unknown default: break
                    }
                    if let data { self.handle(data) }
                    self.receive(t)
                }
            }
        }
    }

    private func handle(_ data: Data) {
        guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let event = obj["event"] as? String else { return }
        let payload = obj["payload"] as? [String: Any]
        switch event {
        case "phx_reply":
            if (payload?["status"] as? String) == "ok", (obj["topic"] as? String)?.hasPrefix("realtime:") == true {
                retry = 0
                report(true)
            }
        case "phx_error", "phx_close":
            reconnect()
        case "postgres_changes":
            guard let d = payload?["data"] as? [String: Any],
                  let table = d["table"] as? String,
                  let type = d["type"] as? String,
                  let record = d["record"] as? [String: Any],
                  let recData = try? JSONSerialization.data(withJSONObject: record) else { return }
            let change = Change(table: table, type: type, record: recData)
            DispatchQueue.main.async { [weak self] in
                MainActor.assumeIsolated { self?.onChange?(change) }
            }
        default:
            break
        }
    }

    private func reconnect() {
        task?.cancel(with: .goingAway, reason: nil)
        task = nil
        report(false)
        guard !stopped else { return }
        retry += 1
        let delay = min(30.0, pow(2.0, Double(min(retry, 5))))
        queue.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self, !self.stopped, self.task == nil else { return }
            self.connect()
        }
    }

    private func report(_ connected: Bool) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated { self?.onStatus?(connected) }
        }
    }
}
