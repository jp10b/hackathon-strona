import Foundation

/// Metryki „wag” – port src/lib/metrics.ts. Każda ma dwie skrajności i złoty środek.
enum MetricKey: String, CaseIterable, Identifiable, Codable, Hashable {
    case temperature, humidity, co2, noise_db, lux, motion_level, distance_cm, occupancy
    var id: String { rawValue }
    var meta: MetricMeta { MetricMeta.all[self]! }
}

enum Status: String, Codable, Hashable {
    case low, ok, high
}

struct MetricMeta {
    let label: String
    let unit: String
    let decimals: Int
    let scale: ClosedRange<Double>
    let low: String?
    let ok: String
    let high: String?
    let symbol: String
    let adviceLow: String?
    let adviceHigh: String?

    static let all: [MetricKey: MetricMeta] = [
        .temperature: .init(label: "Temperatura", unit: "°C", decimals: 1, scale: 14...32,
                            low: "Za zimno", ok: "Komfort cieplny", high: "Za gorąco", symbol: "thermometer.medium",
                            adviceLow: "Sprawdź okno i ogrzewanie.", adviceHigh: "Przewietrz salę albo przysłoń okna."),
        .humidity: .init(label: "Wilgotność", unit: "%", decimals: 0, scale: 10...90,
                         low: "Za sucho", ok: "Komfortowa", high: "Za wilgotno", symbol: "humidity",
                         adviceLow: "Powietrze jest suche – przyda się nawilżacz lub rośliny.", adviceHigh: "Przewietrz salę."),
        .co2: .init(label: "Jakość powietrza", unit: "ppm", decimals: 0, scale: 400...2500,
                    low: nil, ok: "Świeże powietrze", high: "Duszno, spada koncentracja", symbol: "wind",
                    adviceLow: nil, adviceHigh: "Otwórz okno i zrób krótką przerwę na przewietrzenie."),
        .noise_db: .init(label: "Hałas", unit: "dB", decimals: 0, scale: 30...100,
                         low: nil, ok: "Spokojna praca", high: "Za głośno", symbol: "speaker.wave.2",
                         adviceLow: nil, adviceHigh: "Sprawdź, co się dzieje w sali."),
        .lux: .init(label: "Światło", unit: "lx", decimals: 0, scale: 0...2500,
                    low: "Za ciemno, męczą się oczy", ok: "Dobre oświetlenie", high: "Ostre słońce, odblaski na tablicy",
                    symbol: "sun.max",
                    adviceLow: "Włącz światło lub odsłoń żaluzje.", adviceHigh: "Przysłoń żaluzje – światło odbija się od tablicy."),
        .motion_level: .init(label: "Ruch i przerwy", unit: "%", decimals: 0, scale: 0...100,
                             low: "Za długo bez ruchu", ok: "Rytm: praca i przerwa", high: "Bieganie, chaos",
                             symbol: "waveform.path.ecg",
                             adviceLow: "Uczniowie długo siedzą bez ruchu – czas na krótką przerwę ruchową.",
                             adviceHigh: "Sprawdź, co się dzieje w sali."),
        .distance_cm: .init(label: "Postawa przy ławce", unit: "cm", decimals: 0, scale: 5...100,
                            low: "Garbienie się nad ławką", ok: "Dobra odległość", high: "Odchylenie, brak skupienia",
                            symbol: "figure.stand",
                            adviceLow: "Przypomnij uczniom o wyprostowanej postawie.",
                            adviceHigh: "Uczniowie odchylają się od ławek – sprawdź, czy są skupieni."),
        .occupancy: .init(label: "Zatłoczenie sali", unit: "os.", decimals: 0, scale: 0...40,
                          low: "Pusto", ok: "Właściwa liczba osób", high: "Tłok", symbol: "person.2",
                          adviceLow: "Sala jest pusta – sprawdź, czy czujniki w drzwiach działają.",
                          adviceHigh: "W sali jest za dużo osób – sprawdź, co się dzieje."),
    ]
}

extension MetricKey {
    func classify(_ value: Double?, min: Double, max: Double) -> Status? {
        guard let v = value, v.isFinite else { return nil }
        if v < min { return .low }
        if v > max { return .high }
        return .ok
    }

    /// „Za zimno”, „Komfort cieplny”…
    func statusText(_ status: Status?) -> String {
        switch status {
        case .low: return meta.low ?? meta.ok
        case .high: return meta.high ?? meta.ok
        case .ok: return meta.ok
        case nil: return "Brak danych"
        }
    }

    func advice(_ status: Status) -> String? {
        status == .low ? meta.adviceLow : status == .high ? meta.adviceHigh : nil
    }

    /// „23,4” – liczba po polsku, bez jednostki
    func formatNumber(_ value: Double?) -> String {
        guard let v = value, v.isFinite else { return "–" }
        return Fmt.number(v, decimals: meta.decimals)
    }

    /// „23,4 °C”, „45%”, „–”
    func formatValue(_ value: Double?) -> String {
        guard let v = value, v.isFinite else { return "–" }
        return meta.unit == "%" ? "\(formatNumber(v))%" : "\(formatNumber(v)) \(meta.unit)"
    }

    /// Zakres złotego środka: „20,0–24,0” albo „≤ 1000”, gdy skrajność „low” nie występuje
    func rangeText(min: Double, max: Double) -> String {
        meta.low == nil ? "≤ \(formatNumber(max))" : "\(formatNumber(min))–\(formatNumber(max))"
    }
}

enum Fmt {
    private static var cache: [Int: NumberFormatter] = [:]
    private static let lock = NSLock()

    static func number(_ v: Double, decimals: Int) -> String {
        lock.lock(); defer { lock.unlock() }
        let f: NumberFormatter
        if let c = cache[decimals] { f = c } else {
            f = NumberFormatter()
            f.locale = Locale(identifier: "pl_PL")
            f.numberStyle = .decimal
            f.usesGroupingSeparator = false
            f.minimumFractionDigits = decimals
            f.maximumFractionDigits = decimals
            cache[decimals] = f
        }
        return f.string(from: NSNumber(value: v)) ?? "\(v)"
    }

    static func relative(_ date: Date?, now: Date = .now) -> String {
        guard let date else { return "nigdy" }
        let diff = now.timeIntervalSince(date)
        if abs(diff) < 5 { return "przed chwilą" }
        if abs(diff) < 60 { return "\(Int(abs(diff))) s temu" }
        let f = RelativeDateTimeFormatter()
        f.locale = Locale(identifier: "pl_PL")
        f.unitsStyle = .full
        return f.localizedString(for: date, relativeTo: now)
    }

    static func clock(_ date: Date) -> String {
        date.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).locale(Locale(identifier: "pl_PL")))
    }
}
