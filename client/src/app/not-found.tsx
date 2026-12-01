import {
  Home,
  Trophy
} from "@/components/icons";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import React from "react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas text-ink p-6">
      <div className="max-w-md w-full rounded-3xl bg-surface/85 border border-brass-deep/35 shadow-2xl p-8 text-center space-y-5">
        <div className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-brass/15 border border-brass/40 text-brass-bright font-mono text-xs font-black tracking-widest">
          404 • TABLE NOT FOUND
        </div>

        <BrandMark className="h-12 w-16 mx-auto opacity-90" />

        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-brass-bright">
            This seat doesn&apos;t exist
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            The table code or page you&apos;re looking for may have closed or
            moved. Head back to the RummyGo lobby to start or join a live table.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brass hover:opacity-90 text-canvas font-black text-xs uppercase tracking-wider shadow-lg shadow-black/45 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return Home</span>
          </Link>

          <Link
            href="/leaderboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-canvas hover:bg-surface-2 border border-line-strong text-ink hover:text-ink font-bold text-xs uppercase tracking-wider transition"
          >
            <Trophy className="w-3.5 h-3.5 text-brass-bright" />
            <span>Leaderboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
