import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "Równowaga w sali – sala lekcyjna w złotym środku",
  description:
    "System IoT, który mierzy warunki w sali lekcyjnej i sam utrzymuje je w złotym środku: temperaturę, powietrze, hałas, światło i rytm pracy.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${inter.variable} ${geistMono.variable} antialiased`}>
      <body>
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}.pop,.fade-late{opacity:1!important}.draw{stroke-dashoffset:0!important}.marker{left:var(--at)!important}.zone{transform:none!important}.ring{stroke-dashoffset:var(--o)!important}"}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
