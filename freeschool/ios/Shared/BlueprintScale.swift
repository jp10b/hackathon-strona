import SwiftUI

/// Waga jak na stronie: biała kreska na niebieskim arkuszu. Lewa szalka = skrajność „za mało”,
/// prawa = „za dużo”, odważniki to ikony wag poza złotym środkiem. Przechył animuje się sprężyście.
struct BlueprintScale: View {
    let low: [Weight]
    let high: [Weight]
    let tilt: Double
    var showLabels = true
    var lineWidth: CGFloat = 1.3

    private let W: CGFloat = 320
    private let H: CGFloat = 220
    private let pivot = CGPoint(x: 160, y: 62)
    private let arm: CGFloat = 112
    private let drop: CGFloat = 58

    private static let lowTint = Color(hex: 0x9BD4FF)
    private static let highTint = Color(hex: 0xFFB896)

    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width / W, geo.size.height / H)
            drawing
                .frame(width: W, height: H)
                .scaleEffect(s)
                .frame(width: geo.size.width, height: geo.size.height)
        }
        .aspectRatio(W / H, contentMode: .fit)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibility)
    }

    private var accessibility: String {
        if low.isEmpty && high.isEmpty { return "Waga w równowadze" }
        return "Waga przechyla się: za mało \(low.count), za dużo \(high.count)"
    }

    private func end(_ side: CGFloat) -> CGPoint {
        let a = tilt * .pi / 180
        return CGPoint(x: pivot.x + side * arm * cos(a), y: pivot.y + side * arm * sin(a))
    }

    private var drawing: some View {
        let l = end(-1), r = end(1)
        return ZStack {
            // podstawa, słup i podziałka
            Path { p in
                p.move(to: CGPoint(x: pivot.x, y: pivot.y + 8))
                p.addLine(to: CGPoint(x: pivot.x, y: 168))
                p.move(to: CGPoint(x: 128, y: 184)); p.addLine(to: CGPoint(x: 140, y: 168))
                p.addLine(to: CGPoint(x: 180, y: 168)); p.addLine(to: CGPoint(x: 192, y: 184)); p.closeSubpath()
                p.move(to: CGPoint(x: 92, y: 184)); p.addLine(to: CGPoint(x: 228, y: 184))
                var x: CGFloat = 96
                while x < 228 { p.move(to: CGPoint(x: x, y: 184)); p.addLine(to: CGPoint(x: x - 6, y: 191)); x += 10 }
                for d in stride(from: -20.0, through: 20.0, by: 10.0) {
                    let a = (d + 90) * .pi / 180
                    p.move(to: CGPoint(x: pivot.x + 70 * cos(a), y: pivot.y + 8 + 70 * sin(a)))
                    p.addLine(to: CGPoint(x: pivot.x + (d == 0 ? 80 : 76) * cos(a), y: pivot.y + 8 + (d == 0 ? 80 : 76) * sin(a)))
                }
            }
            .stroke(.white.opacity(0.85), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round))

            // złota wskazówka – pokazuje przechył
            Path { p in
                p.move(to: CGPoint(x: pivot.x, y: pivot.y + 8))
                p.addLine(to: CGPoint(x: pivot.x, y: pivot.y + 84))
            }
            .stroke(Palette.gold, style: StrokeStyle(lineWidth: lineWidth + 0.4, lineCap: .round))
            .rotationEffect(.degrees(-tilt), anchor: UnitPoint(x: pivot.x / W, y: (pivot.y + 8) / H))

            // belka
            Path { p in p.move(to: l); p.addLine(to: r) }
                .stroke(.white, style: StrokeStyle(lineWidth: lineWidth + 0.6, lineCap: .round))
            Circle().stroke(.white, lineWidth: lineWidth).frame(width: 8, height: 8).position(l)
            Circle().stroke(.white, lineWidth: lineWidth).frame(width: 8, height: 8).position(r)

            pan(at: l, weights: low, tint: Self.lowTint, label: "ZA MAŁO · \(low.count)")
            pan(at: r, weights: high, tint: Self.highTint, label: "ZA DUŻO · \(high.count)")

            Circle().fill(Palette.blueprint).frame(width: 15, height: 15).position(pivot)
            Circle().stroke(Palette.gold, lineWidth: lineWidth + 0.5).frame(width: 15, height: 15).position(pivot)

            if showLabels {
                Text("ZŁOTY ŚRODEK")
                    .font(.mono(9, .medium)).tracking(1.2)
                    .foregroundStyle(Palette.gold)
                    .position(x: pivot.x, y: 22)
                Text("PRZECHYŁ \(tilt >= 0 ? "+" : "")\(Fmt.number(tilt, decimals: 1))°")
                    .font(.mono(9)).tracking(1.2)
                    .foregroundStyle(.white.opacity(0.75))
                    .position(x: pivot.x, y: 206)
            }
        }
        .animation(.spring(response: 1.1, dampingFraction: 0.55), value: tilt)
    }

    private func pan(at top: CGPoint, weights: [Weight], tint: Color, label: String) -> some View {
        let rimY = top.y + drop
        let half: CGFloat = 46
        return ZStack {
            Path { p in
                p.move(to: top); p.addLine(to: CGPoint(x: top.x - half, y: rimY))
                p.move(to: top); p.addLine(to: CGPoint(x: top.x + half, y: rimY))
                p.move(to: CGPoint(x: top.x - half - 4, y: rimY)); p.addLine(to: CGPoint(x: top.x + half + 4, y: rimY))
            }
            .stroke(.white.opacity(0.85), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
            Path { p in
                p.move(to: CGPoint(x: top.x - half - 4, y: rimY))
                p.addQuadCurve(to: CGPoint(x: top.x + half + 4, y: rimY), control: CGPoint(x: top.x, y: rimY + 26))
            }
            .stroke(weights.isEmpty ? .white.opacity(0.85) : tint, style: StrokeStyle(lineWidth: lineWidth + 0.3, lineCap: .round))

            HStack(spacing: 4) {
                ForEach(weights.prefix(3)) { w in
                    RoundedRectangle(cornerRadius: 3)
                        .fill(tint.opacity(0.22))
                        .overlay(RoundedRectangle(cornerRadius: 3).stroke(tint, lineWidth: 1))
                        .overlay(Image(systemName: w.key.meta.symbol).font(.system(size: 9, weight: .semibold)).foregroundStyle(.white))
                        .frame(width: 18, height: 18)
                }
                if weights.count > 3 {
                    Text("+\(weights.count - 3)").font(.mono(9)).foregroundStyle(.white)
                }
            }
            .position(x: top.x, y: rimY - 10)

            if showLabels {
                Text(label)
                    .font(.mono(8.5)).tracking(1)
                    .foregroundStyle(.white.opacity(0.75))
                    .position(x: top.x, y: rimY + 26)
            }
        }
    }
}

#Preview {
    BlueprintScale(low: [Weight(key: .humidity, severity: 0.3)], high: [Weight(key: .temperature, severity: 0.5)], tilt: 1.5)
        .background(BlueprintGrid())
        .frame(height: 240)
}
