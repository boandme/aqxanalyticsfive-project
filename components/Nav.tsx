"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: [string, string, string][] = [["/demands", "Demands", "Demands"], ["/plan", "Next session", "Plan"], ["/check", "Readiness check", "Check"], ["/explorer", "Match explorer", "Matches"], ["/method", "Method", "Method"]];

export function Nav() {
  const path = usePathname();
  return (
    <ul className="flex items-center text-[15px] sm:text-base">
      {LINKS.map(([h, l, s]) => (
        <li key={h}><Link className="navlink whitespace-nowrap" href={h} aria-current={path === h || path === `${h}/` ? "page" : undefined}><span className="hidden sm:inline">{l}</span><span className="sm:hidden">{s}</span></Link></li>
      ))}
    </ul>
  );
}
