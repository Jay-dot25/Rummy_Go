"use client";

/**
 * DekkoSplash: app-boot splash. Painted as part of the very first HTML so the
 * brand is what players see first, then fades away once the app is interactive.
 * Shown once per browser session to stay out of the way afterwards.
 */
import React, { useEffect, useState } from "react";
import BrandMark from "./BrandMark";

const SESSION_KEY = "dekko_splash_seen_v1";

export const DekkoSplash: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) {
      setVisible(false);
      return;
    }
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Private mode / storage disabled: just show the splash once and move on.
    }

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const holdMs = reduced ? 200 : 1000;
    const fadeMs = reduced ? 120 : 450;

    const fadeTimer = window.setTimeout(() => setFading(true), holdMs);
    const hideTimer = window.setTimeout(
      () => setVisible(false),
      holdMs + fadeMs
    );
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-canvas transition-opacity ${
        fading ? "opacity-0 duration-500" : "opacity-100 duration-150"
      }`}
    >
      <BrandMark className="h-16 w-24 sm:h-20 sm:w-28 drop-shadow-[0_10px_28px_rgba(200,162,78,0.35)]" />
      <div className="mt-5 font-display text-3xl sm:text-4xl font-black tracking-[0.18em] text-brass-bright leading-none">
        DEKKO
      </div>
      <div className="mt-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-muted">
        13-card rummy &middot; live video tables
      </div>
    </div>
  );
};

export default DekkoSplash;
