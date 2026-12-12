import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Równowaga w sali",
  description: "Złoty środek w klasie: powietrze, ciepło, światło, hałas, ruch i postawa – na żywo z ESP32.",
};

export const viewport: Viewport = {
  themeColor: "#f3eee2",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
