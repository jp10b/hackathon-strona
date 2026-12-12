import Foundation

/// Pogoda na zewnątrz z Open-Meteo (to samo źródło, którego używa backend przy decyzji o oknie i wentylatorze).
struct OutdoorWeather: Hashable {
    let temperature: Double
    let humidity: Double
    let forecast: [(Date, Double)]

    static func == (a: Self, b: Self) -> Bool { a.temperature == b.temperature && a.humidity == b.humidity }
    func hash(into h: inout Hasher) { h.combine(temperature); h.combine(humidity) }

    /// Temperatura za ~3 h z prognozy godzinowej
    var inThreeHours: Double? { forecast.first { $0.0 >= Date().addingTimeInterval(3 * 3600) }?.1 }

    static func fetch(lat: Double = 52.23, lon: Double = 21.01) async throws -> OutdoorWeather {
        var c = URLComponents(string: "https://api.open-meteo.com/v1/forecast")!
        c.queryItems = [
            .init(name: "latitude", value: "\(lat)"), .init(name: "longitude", value: "\(lon)"),
            .init(name: "current", value: "temperature_2m,relative_humidity_2m"),
            .init(name: "hourly", value: "temperature_2m"),
            .init(name: "timezone", value: "UTC"), .init(name: "forecast_days", value: "2"),
        ]
        let (data, _) = try await URLSession.shared.data(from: c.url!)
        struct R: Decodable {
            struct Cur: Decodable { let temperature_2m: Double; let relative_humidity_2m: Double }
            struct Hourly: Decodable { let time: [String]; let temperature_2m: [Double?] }
            let current: Cur
            let hourly: Hourly?
        }
        let r = try JSONDecoder().decode(R.self, from: data)
        var fc: [(Date, Double)] = []
        if let h = r.hourly {
            for (i, t) in h.time.enumerated() {
                if let d = PGDate.parse(t + ":00Z"), i < h.temperature_2m.count, let v = h.temperature_2m[i] { fc.append((d, v)) }
            }
        }
        return OutdoorWeather(temperature: r.current.temperature_2m, humidity: r.current.relative_humidity_2m, forecast: fc)
    }
}
