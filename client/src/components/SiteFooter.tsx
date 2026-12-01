"use client";

import Link from "next/link";
import React from "react";
import { usePathname } from "next/navigation";
import BrandMark from "./BrandMark";

const FOOTER_LINKS = [
  { href: "/rules", label: "Rules" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
];

/**
 * Site-wide footer. Suppressed on live table routes so the 100dvh
 * game layout stays fixed and edge-to-edge.
 */
export const SiteFooter: React.FC = () => {
  const pathname = usePathname();
  if (pathname?.startsWith("/room/")) return null;

  return (
    <footer className="border-t border-line bg-canvas">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-ink-muted">
          <BrandMark className="h-4 w-6" />
          <span className="text-[11px]">
            RummyGo. Pools are play points; no real money is wagered or awarded.
          </span>
        </div>
        <nav
          aria-label="Footer"
          className="flex items-center gap-4 text-[11px] font-bold uppercase tracking-wider"
        >
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-ink-muted hover:text-brass-bright transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
};

export default SiteFooter;
