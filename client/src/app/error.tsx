"use client";

import {
  AlertTriangle,
  Home,
  RotateCcw
} from "@/components/icons";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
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
    <div className="min-h-screen flex items-center justify-center bg-canvas text-ink p-6">
      <div className="max-w-md w-full rounded-3xl bg-surface/85 border border-brass-deep/35 shadow-2xl p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-brass/15 border border-brass/40 text-brass-bright flex items-center justify-center shadow-lg">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2 text-[11px] font-black uppercase tracking-[0.22em] text-brass-bright">
            <BrandMark className="h-4 w-6" />
            <span>RummyGo</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-brass-bright">
            Something went wrong at the table
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            An unexpected error interrupted this screen. Your active seat and
            match state stay safely synced on the server.
          </p>
        </div>

        {error?.digest && (
          <div className="text-[10px] font-mono text-ink-muted bg-canvas/80 border border-line rounded-xl px-3 py-1.5 inline-block">
            Ref: {error.digest}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brass hover:opacity-90 text-canvas font-black text-xs uppercase tracking-wider shadow-lg shadow-black/45 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-canvas hover:bg-surface-2 border border-line-strong text-ink hover:text-ink font-bold text-xs uppercase tracking-wider transition"
          >
            <Home className="w-3.5 h-3.5 text-brass-bright" />
            <span>Back to Lobby</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
