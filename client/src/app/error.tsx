"use client";

import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import Link from "next/link";
import React, { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RummyGo UI Error Boundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950 via-zinc-950 to-black text-white p-6">
      <div className="max-w-md w-full rounded-3xl bg-zinc-900/85 border border-amber-500/35 shadow-2xl p-8 text-center space-y-5 backdrop-blur-md">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shadow-lg">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-black uppercase tracking-[0.22em] text-amber-400">
            ♠ RummyGo
          </div>
          <h1 className="font-serif-luxury text-2xl font-bold text-[#f6e09e]">
            Something went wrong at the table
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            An unexpected error interrupted this screen. Your active seat and
            match state stay safely synced on the server.
          </p>
        </div>

        {error?.digest && (
          <div className="text-[10px] font-mono text-zinc-500 bg-zinc-950/80 border border-zinc-800 rounded-xl px-3 py-1.5 inline-block">
            Ref: {error.digest}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-zinc-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 hover:text-white font-bold text-xs uppercase tracking-wider transition"
          >
            <Home className="w-3.5 h-3.5 text-amber-400" />
            <span>Back to Lobby</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
