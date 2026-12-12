import BackgroundTasks
import Foundation
import UserNotifications

/// Powiadomienia lokalne o alertach z dziennika sal.
/// Bez płatnego konta Apple nie ma pushy z serwera, więc telefon sam pilnuje nowych zdarzeń:
/// na żywo (Realtime), co 15 s przy otwartej aplikacji i w tle przez BGAppRefreshTask.
@MainActor
final class Notifier: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notifier()
    nonisolated static let refreshTask = "pl.freeschool.refresh"

    private let defaults = UserDefaults.standard
    private enum K {
        static let lastId = "notify.lastEventId"
        static let enabled = "notify.enabled"
        static let actions = "notify.actions"
        static let muted = "notify.mutedRooms"
        static let unread = "notify.unread"
    }

    /// Kliknięte powiadomienie → id sali do otwarcia
    var onOpenRoom: ((String) -> Void)?
    var roomNames: [String: String] = [:]

    var enabled: Bool {
        get { defaults.object(forKey: K.enabled) as? Bool ?? true }
        set { defaults.set(newValue, forKey: K.enabled) }
    }
    var includeActions: Bool {
        get { defaults.bool(forKey: K.actions) }
        set { defaults.set(newValue, forKey: K.actions) }
    }
    var mutedRooms: Set<String> {
        get { Set(defaults.stringArray(forKey: K.muted) ?? []) }
        set { defaults.set(Array(newValue), forKey: K.muted) }
    }
    private(set) var unread: Int {
        get { defaults.integer(forKey: K.unread) }
        set { defaults.set(newValue, forKey: K.unread); UNUserNotificationCenter.current().setBadgeCount(newValue) }
    }

    func setUp() {
        UNUserNotificationCenter.current().delegate = self
    }

    @discardableResult
    func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    func permissionStatus() async -> UNAuthorizationStatus {
        await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }

    func markAllRead() { unread = 0 }

    /// Przy pierwszym uruchomieniu nie zasypujemy historią – zapamiętujemy tylko ostatni id.
    func prime(lastId: Int) {
        if defaults.object(forKey: K.lastId) == nil { defaults.set(lastId, forKey: K.lastId) }
    }

    var lastSeenId: Int { defaults.integer(forKey: K.lastId) }

    /// Nowe zdarzenia (dowolna kolejność) → powiadomienia o tych, których jeszcze nie było.
    func process(_ events: [RoomEvent]) {
        guard defaults.object(forKey: K.lastId) != nil else {
            prime(lastId: events.map(\.id).max() ?? 0)
            return
        }
        let last = lastSeenId
        let fresh = events.filter { $0.id > last }.sorted { $0.id < $1.id }
        guard let maxId = fresh.last?.id else { return }
        defaults.set(maxId, forKey: K.lastId)
        guard enabled else { return }
        let muted = mutedRooms
        for e in fresh where !muted.contains(e.roomId) && (e.isAlert || (includeActions && e.kind == "action")) {
            post(e)
        }
    }

    private func post(_ e: RoomEvent) {
        let c = UNMutableNotificationContent()
        let room = roomNames[e.roomId] ?? "Sala"
        c.title = e.isAlert ? "⚠️ \(room)" : room
        c.subtitle = e.isAlert ? e.message : ""
        c.body = e.isAlert ? (e.advice ?? "Sprawdź salę w aplikacji.") : e.message
        c.sound = e.isAlert ? .default : nil
        c.threadIdentifier = e.roomId
        c.userInfo = ["roomId": e.roomId]
        if e.isAlert {
            unread += 1
            c.badge = NSNumber(value: unread)
            c.interruptionLevel = .timeSensitive
        }
        let req = UNNotificationRequest(identifier: "event-\(e.id)", content: c, trigger: nil)
        UNUserNotificationCenter.current().add(req)
    }

    /// Próbne powiadomienie po kilku sekundach – można zablokować telefon i zobaczyć je na ekranie blokady.
    func sendTest(room: String, delay: TimeInterval = 5) {
        let c = UNMutableNotificationContent()
        c.title = "⚠️ \(room)"
        c.subtitle = "Hałas: Za głośno (82 dB)"
        c.body = "Sprawdź, co się dzieje w sali. (powiadomienie próbne)"
        c.sound = .default
        let req = UNNotificationRequest(identifier: "test-\(UUID())", content: c,
                                        trigger: UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false))
        UNUserNotificationCenter.current().add(req)
    }

    // MARK: - UNUserNotificationCenterDelegate

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound, .badge]
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let id = response.notification.request.content.userInfo["roomId"] as? String
        await MainActor.run {
            if let id { self.onOpenRoom?(id) }
        }
    }

    // MARK: - Odświeżanie w tle

    nonisolated static func registerBackgroundTask() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: refreshTask, using: nil) { task in
            guard let task = task as? BGAppRefreshTask else { return }
            scheduleBackgroundRefresh()
            let work = Task {
                await Notifier.shared.checkInBackground()
                task.setTaskCompleted(success: true)
            }
            task.expirationHandler = { work.cancel() }
        }
    }

    nonisolated static func scheduleBackgroundRefresh() {
        let req = BGAppRefreshTaskRequest(identifier: refreshTask)
        req.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(req)
    }

    func checkInBackground() async {
        guard let api = try? SupabaseREST.fromConfig() else { return }
        if roomNames.isEmpty, let rooms = try? await api.rooms() {
            roomNames = Dictionary(rooms.map { ($0.id, $0.name) }, uniquingKeysWith: { a, _ in a })
        }
        if let events = try? await api.events(afterId: lastSeenId) { process(events) }
    }
}
