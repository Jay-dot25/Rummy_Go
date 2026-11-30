import { Home, Trophy } from "lucide-react";
import Link from "next/link";
import React from "react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950 via-zinc-950 to-black text-white p-6">
      <div className="max-w-md w-full rounded-3xl bg-zinc-900/85 border border-amber-500/35 shadow-2xl p-8 text-center space-y-5 backdrop-blur-md">
        <div className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[#f6e09e] font-mono text-xs font-black tracking-widest">
          404 • TABLE NOT FOUND
        </div>

        <div className="text-4xl tracking-[0.25em] text-amber-300/90 select-none">
          ♠ ♥ ♦ ♣
        </div>

        <div className="space-y-2">
          <h1 className="font-serif-luxury text-2xl sm:text-3xl font-bold text-[#f6e09e]">
            This seat doesn&apos;t exist
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            The table code or page you&apos;re looking for may have closed or
            moved. Head back to the RummyGo lobby to start or join a live table.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-zinc-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return Home</span>
          </Link>

          <Link
            href="/leaderboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 hover:text-white font-bold text-xs uppercase tracking-wider transition"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Leaderboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
