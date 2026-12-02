"use client";

/**
 * DekkoSplash: app-boot splash. Painted as part of the very first HTML so the
 * brand is what players see first, then it clears itself to reveal the app.
 *
 * Sequence (~2.0s), pure CSS transitions + React state:
 *   Phase 1 RIFLE (0.00-0.62s): two brass-trimmed navy card stacks snap inward
 *     with rapid alternating flicks (interleaving a hand).
 *   Phase 2 FAN   (0.62-1.33s): the stacks dissolve into a 5-card arc
 *     (A, K, DEKKO star, Q, J) in warm ivory with brass borders; the center
 *     card flips rotateY(180deg) to lock the Dekko brass emblem; the Fraunces
 *     DEKKO wordmark rises with a brass underline sweep.
 *   Phase 3 DEAL  (1.33-1.99s): the five cards shoot outward off-screen as if
 *     dealing to a table, while the dark canvas splits away horizontally.
 *
 * Once per browser session (sessionStorage "dekko_splash_seen").
 * Tap/click anywhere to skip. prefers-reduced-motion skips straight to the app.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";

const SESSION_KEY = "dekko_splash_seen";

type Phase = "riffle" | "fan" | "deal" | "done";

interface FanCard {
  id: string;
  rank?: string;
  suit?: string;
  accent: "navy" | "clay" | "brass";
  /** fan pose */
  fx: string;
  fy: string;
  fr: string;
  /** deal-out vector */
  dx: string;
  dy: string;
  dr: string;
  /** transition delays */
  fanDelay: string;
  dealDelay: string;
  flips: boolean;
}

const FAN_CARDS: FanCard[] = [
  { id: "as", rank: "A", suit: "♠", accent: "navy", fx: "-19vmin", fy: "2.4vmin", fr: "-24deg", dx: "-38vw", dy: "-56vh", dr: "-64deg", fanDelay: "0.00s", dealDelay: "0.00s", flips: false },
  { id: "kh", rank: "K", suit: "♥", accent: "clay", fx: "-9.6vmin", fy: "-1.2vmin", fr: "-12deg", dx: "37vw", dy: "-58vh", dr: "58deg", fanDelay: "0.06s", dealDelay: "0.03s", flips: false },
  { id: "star", accent: "brass", fx: "0vmin", fy: "-2.6vmin", fr: "0deg", dx: "0vw", dy: "-88vh", dr: "18deg", fanDelay: "0.12s", dealDelay: "0.055s", flips: true },
  { id: "qd", rank: "Q", suit: "♦", accent: "clay", fx: "9.6vmin", fy: "-1.2vmin", fr: "12deg", dx: "-40vw", dy: "56vh", dr: "-58deg", fanDelay: "0.18s", dealDelay: "0.03s", flips: false },
  { id: "jc", rank: "J", suit: "♣", accent: "navy", fx: "19vmin", fy: "2.4vmin", fr: "24deg", dx: "40vw", dy: "56vh", dr: "64deg", fanDelay: "0.24s", dealDelay: "0.00s", flips: false },
];

const DekkoStar: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M12 2.6l2.85 6.1 6.7.75-5.05 4.55 1.4 6.6L12 17.6 6.1 20.6l1.4-6.6-5.05-4.55 6.7-.75L12 2.6z" />
  </svg>
);

const CardFace: React.FC<{
  rank?: string;
  suit?: string;
  accent: "navy" | "clay" | "brass";
  back?: boolean;
}> = ({ rank, suit, accent, back = false }) => {
  if (back) {
    return (
      <div className="dekko-card-face dekko-card-backface">
        <DekkoStar className="dekko-card-backstar" />
      </div>
    );
  }
  if (accent === "brass") {
    return (
      <div className="dekko-card-face dekko-card-frontface dekko-card-emblem">
        <DekkoStar className="dekko-card-emblem-star" />
        <span className="dekko-card-emblem-word">DEKKO</span>
      </div>
    );
  }
  const ink = accent === "clay" ? "dekko-suit-clay" : "dekko-suit-navy";
  return (
    <div className="dekko-card-face dekko-card-frontface">
      <span className={`dekko-card-corner dekko-card-corner-tl ${ink}`}>
        {rank}
        <i>{suit}</i>
      </span>
      <span className={`dekko-card-pip ${ink}`}>{suit}</span>
      <span className={`dekko-card-corner dekko-card-corner-br ${ink}`}>
        {rank}
        <i>{suit}</i>
      </span>
    </div>
  );
};

export const DekkoSplash: React.FC = () => {
  const [phase, setPhase] = useState<Phase>("riffle");
  const [fanIn, setFanIn] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);

  const skip = useCallback(() => {
    clearTimers();
    setSkipping(true);
    timers.current.push(window.setTimeout(() => setPhase("done"), 190));
  }, [clearTimers]);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      seen = false;
    }
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (seen || reduced) {
      setPhase("done");
      return;
    }
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // storage unavailable: play once this mount only
    }
    timers.current.push(window.setTimeout(() => setPhase("fan"), 620));
    timers.current.push(window.setTimeout(() => setPhase("deal"), 1330));
    timers.current.push(window.setTimeout(() => setPhase("done"), 1990));
    return clearTimers;
  }, [clearTimers]);

  // One frame after entering the fan phase, apply fanned transforms so the
  // CSS transitions animate from the collapsed center.
  useEffect(() => {
    if (phase !== "fan") return;
    const raf = window.requestAnimationFrame(() => setFanIn(true));
    return () => window.cancelAnimationFrame(raf);
  }, [phase]);

  if (phase === "done") return null;

  const dealing = phase === "deal";
  const fanned = (phase === "fan" && fanIn) || dealing;
  const showStacks = phase === "riffle" || phase === "fan";

  return (
    <div
      aria-hidden="true"
      onPointerDown={skip}
      className={`dekko-splash fixed inset-0 z-[100] overflow-hidden select-none cursor-pointer${
        skipping ? " dekko-splash-skip" : ""
      }`}
    >
      {/* Split canvas backdrop (two halves part horizontally during the deal-out) */}
      <div className={`dekko-backdrop dekko-backdrop-top${dealing ? " dekko-backdrop-split" : ""}`} />
      <div className={`dekko-backdrop dekko-backdrop-bottom${dealing ? " dekko-backdrop-split" : ""}`} />
      <div className={`dekko-seam${dealing ? " dekko-seam-out" : ""}`} />

      <div className="dekko-stage">
        {/* Phase 1: riffle shuffle stacks */}
        {showStacks && (
          <div className={`dekko-stacks${phase === "fan" ? " dekko-stacks-out" : ""}`}>
            <div className="dekko-stack dekko-stack-left">
              {[0, 1, 2].map((i) => (
                <div key={i} className="dekko-stack-card" style={{ "--sd": `${i * 0.07}s` } as React.CSSProperties}>
                  <DekkoStar className="dekko-stack-star" />
                </div>
              ))}
            </div>
            <div className="dekko-stack dekko-stack-right">
              {[0, 1, 2].map((i) => (
                <div key={i} className="dekko-stack-card" style={{ "--sd": `${i * 0.07 + 0.035}s` } as React.CSSProperties}>
                  <DekkoStar className="dekko-stack-star" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Phases 2 & 3: five-card fan */}
        {(phase === "fan" || dealing) && (
          <div className="dekko-fan">
            {FAN_CARDS.map((card) => (
              <div
                key={card.id}
                className={`dekko-fan-card${fanned ? " dekko-fan-in" : ""}${
                  dealing ? " dekko-fan-deal" : ""
                }`}
                style={
                  {
                    "--fx": card.fx,
                    "--fy": card.fy,
                    "--fr": card.fr,
                    "--dx": card.dx,
                    "--dy": card.dy,
                    "--dr": card.dr,
                    "--fd": card.fanDelay,
                    "--dd": card.dealDelay,
                  } as React.CSSProperties
                }
              >
                {card.flips ? (
                  <div className={`dekko-flip${fanned ? " dekko-flip-on" : ""}`}>
                    <div className="dekko-flip-inner">
                      <div className="dekko-flip-face dekko-flip-back">
                        <CardFace accent="brass" back />
                      </div>
                      <div className="dekko-flip-face dekko-flip-front">
                        <CardFace accent="brass" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <CardFace rank={card.rank} suit={card.suit} accent={card.accent} />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Wordmark + brass underline sweep */}
        <div className={`dekko-wordmark-wrap${fanned && !dealing ? " dekko-wordmark-in" : ""}${dealing ? " dekko-wordmark-out" : ""}`}>
          <div className="dekko-wordmark font-display">DEKKO</div>
          <div className="dekko-underline" />
          <div className="dekko-wordmark-sub">13-CARD RUMMY &middot; LIVE VIDEO TABLES</div>
        </div>

        <div className="dekko-skip-hint">tap to skip</div>
      </div>
    </div>
  );
};

export default DekkoSplash;
