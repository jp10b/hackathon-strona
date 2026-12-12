import Foundation

/// Konfiguracja z Info.plist (wartości wstawia scripts/configure.sh przez Secrets.xcconfig).
/// Aplikacja zna tylko adres i KLUCZ PUBLICZNY Supabase – RLS daje jej wyłącznie odczyt.
enum AppConfig {
    static func value(_ key: String) -> String {
        (Bundle.main.object(forInfoDictionaryKey: key) as? String)?
            .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    }

    static var supabaseURL: URL? { URL(string: value("SupabaseURL")) }
    static var supabaseKey: String { value("SupabaseKey") }
    static var isConfigured: Bool { supabaseURL != nil && !supabaseKey.isEmpty }

    /// Domyślny adres API strony (sterowanie); w aplikacji można go zmienić w Ustawieniach.
    static var defaultApiURL: String { value("ApiURL") }
}
