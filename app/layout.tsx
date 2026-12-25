import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Nav } from "@/components/Nav";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/600.css";
import "@fontsource/barlow-semi-condensed/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "PeakReady: return-to-play targets from the hardest minutes of real matches",
  description: "Position-specific worst-case running demands from open broadcast tracking of 20 A-League matches, and a readiness check for rehab and training sessions.",
};
export const viewport: Viewport = { themeColor: "#111827", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-paper">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 bg-white px-3 py-2 z-50">Skip to content</a>
        <header className="border-b-[3px] border-ink bg-white">
          <nav aria-label="Main" className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4">
            <Link href="/" className="flex shrink-0 items-center gap-2 py-3 text-xl font-bold" style={{ fontFamily: "var(--font-cond)" }} aria-label="PeakReady home"><Logo /><span className="hidden sm:inline">PeakReady</span></Link>
            <Nav />
          </nav>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t-[3px] border-ink bg-white">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-6 text-[15px] text-muted">
            <p>Data: <a className="underline" href="https://github.com/SkillCorner/opendata">SkillCorner Open Data</a> (MIT licence), broadcast tracking of 20 A-League 2024/25 matches. Thanks to SkillCorner for releasing it.</p>
            <p>PeakReady gives conditioning targets. Clearance to play is a decision for the medical team.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
