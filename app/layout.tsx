import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import "./globals.css";

export const metadata: Metadata = {
  title: "PeakReady: return-to-play targets from the hardest minutes of real matches",
  description: "Position-specific worst-case running demands from open broadcast tracking of 20 A-League matches, and a readiness check for rehab and training sessions.",
};
export const viewport: Viewport = { themeColor: "#0b6e4f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 bg-white px-3 py-2 rounded z-50">Skip to content</a>
        <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
          <nav aria-label="Main" className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight" aria-label="PeakReady home"><Logo /><span className="hidden sm:inline">PeakReady</span></Link>
            <ul className="flex items-center gap-0.5 text-sm sm:gap-1 sm:text-[15px]">
              {[["/demands", "Demands", "Demands"], ["/check", "Readiness check", "Check"], ["/explorer", "Match explorer", "Matches"], ["/method", "Method", "Method"]].map(([h, l, s]) => (
                <li key={h}><Link className="whitespace-nowrap rounded-md px-1.5 py-1.5 hover:bg-brand-soft sm:px-3" href={h}><span className="hidden sm:inline">{l}</span><span className="sm:hidden">{s}</span></Link></li>
              ))}
            </ul>
          </nav>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-6 text-sm text-muted">
            <p>Data: <a className="underline" href="https://github.com/SkillCorner/opendata">SkillCorner Open Data</a> (MIT licence), broadcast tracking of 20 A-League 2024/25 matches. Thanks to SkillCorner for releasing it.</p>
            <p>PeakReady gives conditioning targets. Clearance to play is a decision for the medical team.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
