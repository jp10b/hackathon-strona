import SwiftUI

/// Biała karta z cienką ramką.
struct Card<Content: View>: View {
    var padding: CGFloat = 16
    var tint: Color = Palette.card
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(tint, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.line, lineWidth: 1))
    }
}

/// 8 pasków – po jednym na wagę, w kolorze stanu (jak na liście klas na stronie).
struct StatusBars: View {
    let status: [MetricKey: Status]
    var height: CGFloat = 4
    var spacing: CGFloat = 5
    var body: some View {
        HStack(spacing: spacing) {
            ForEach(MetricKey.allCases) { k in
                Capsule().fill(Palette.status(status[k])).frame(height: height)
            }
        }
        .accessibilityHidden(true)
    }
}

/// „● Za gorąco”
struct StatusPill: View {
    let key: MetricKey
    let status: Status?
    var compact = false
    var body: some View {
        let color: Color = status == .ok ? Palette.online : status == nil ? Palette.inkFaint : Palette.status(status)
        HStack(spacing: 5) {
            Circle().fill(color).frame(width: 6, height: 6)
            Text(key.statusText(status))
                .lineLimit(1)
        }
        .font(.system(size: compact ? 11 : 12, weight: .medium))
        .foregroundStyle(status == .low ? Palette.low : status == .high ? Palette.high : Palette.inkSoft)
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(status == .low ? Palette.lowWash : status == .high ? Palette.highWash : Palette.card, in: Capsule())
        .overlay(Capsule().stroke(status == .low ? Palette.lowSoft : status == .high ? Palette.highSoft : Palette.line))
    }
}

/// „● online · odczyt przed chwilą”
struct OnlineLabel: View {
    let online: Bool
    let lastAt: Date?
    let now: Date
    var body: some View {
        HStack(spacing: 6) {
            Circle().fill(online ? Palette.online : Palette.inkFaint).frame(width: 7, height: 7)
            Text(online ? "online" : "offline")
            Text("· odczyt \(Fmt.relative(lastAt, now: now))").foregroundStyle(Palette.inkFaint)
        }
        .font(.system(size: 13))
        .foregroundStyle(Palette.inkSoft)
        .lineLimit(1)
    }
}

/// Duży procent: „75 %”
struct BalanceNumber: View {
    let balance: Int?
    var size: CGFloat = 40
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 2) {
            Text(balance.map(String.init) ?? "–")
                .font(.system(size: size, weight: .regular))
                .tracking(-size * 0.03)
                .monospacedDigit()
                .contentTransition(.numericText())
            Text("%")
                .font(.system(size: size * 0.42))
                .foregroundStyle(Palette.inkFaint)
        }
        .foregroundStyle(Palette.balance(balance))
    }
}

/// Mała etykieta nad liczbą („Indeks równowagi”)
struct Eyebrow: View {
    let text: String
    var body: some View {
        Text(text).font(.system(size: 13)).foregroundStyle(Palette.inkSoft)
    }
}
