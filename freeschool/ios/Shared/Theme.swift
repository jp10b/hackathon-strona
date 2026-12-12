import SwiftUI

/// Kolory panelu freeschool (src/app/(dashboard)/globals.css).
enum Palette {
    static let paper = Color(hex: 0xFAFAFA)
    static let paperDeep = Color(hex: 0xF1F1F3)
    static let card = Color.white
    static let line = Color(hex: 0xE6E6EA)
    static let ink = Color(hex: 0x17181A)
    static let inkSoft = Color(hex: 0x55565C)
    static let inkFaint = Color(hex: 0x9A9BA3)

    static let gold = Color(hex: 0xE5A50F)
    static let goldDeep = Color(hex: 0x8F5F06)
    static let goldSoft = Color(hex: 0xF9E2A6)
    static let goldWash = Color(hex: 0xFDF6E1)

    static let low = Color(hex: 0x2563EB)
    static let lowSoft = Color(hex: 0xD5E2FD)
    static let lowWash = Color(hex: 0xEFF4FF)

    static let high = Color(hex: 0xD9432B)
    static let highSoft = Color(hex: 0xFAD6CF)
    static let highWash = Color(hex: 0xFFF2EF)

    static let online = Color(hex: 0x22A55B)
    static let blueprint = Color(hex: 0x14418F)

    static func status(_ s: Status?) -> Color {
        switch s {
        case .low: return low
        case .high: return high
        case .ok: return gold
        case nil: return line
        }
    }

    static func wash(_ s: Status?) -> Color {
        switch s {
        case .low: return lowWash
        case .high: return highWash
        default: return .clear
        }
    }

    static func led(_ l: Led) -> Color {
        switch l {
        case .green: return online
        case .yellow: return gold
        case .red: return high
        }
    }

    /// Kolor indeksu równowagi: złoty środek, a poniżej 60% czerwień
    static func balance(_ b: Int?) -> Color {
        guard let b else { return inkFaint }
        return b >= 100 ? ink : b >= 60 ? ink : high
    }
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }
}

extension Font {
    static func mono(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .monospaced)
    }
}

/// Logo jak na stronie: dwa okręgi na czarnym kafelku + napis „freeschool”.
struct Wordmark: View {
    var size: CGFloat = 22
    var body: some View {
        HStack(spacing: size * 0.35) {
            LogoMark(size: size * 1.15)
            Text("freeschool")
                .font(.system(size: size, weight: .bold))
                .tracking(-size * 0.04)
                .foregroundStyle(Palette.ink)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("freeschool")
    }
}

struct LogoMark: View {
    var size: CGFloat = 28
    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.25, style: .continuous)
            .fill(Palette.ink)
            .frame(width: size, height: size)
            .overlay {
                HStack(spacing: -size * 0.06) {
                    Circle().stroke(.white, lineWidth: size * 0.1).frame(width: size * 0.32, height: size * 0.32)
                    Circle().stroke(.white, lineWidth: size * 0.1).frame(width: size * 0.32, height: size * 0.32)
                }
            }
    }
}

/// Niebieski arkusz z siatką – tło wagi (klasa .blueprint na stronie).
struct BlueprintGrid: View {
    var body: some View {
        Canvas { ctx, size in
            func grid(_ step: CGFloat, _ alpha: Double) {
                var p = Path()
                var x: CGFloat = 0
                while x <= size.width { p.move(to: .init(x: x, y: 0)); p.addLine(to: .init(x: x, y: size.height)); x += step }
                var y: CGFloat = 0
                while y <= size.height { p.move(to: .init(x: 0, y: y)); p.addLine(to: .init(x: size.width, y: y)); y += step }
                ctx.stroke(p, with: .color(.white.opacity(alpha)), lineWidth: 1)
            }
            grid(12, 0.06)
            grid(60, 0.16)
        }
        .background(Palette.blueprint)
    }
}
