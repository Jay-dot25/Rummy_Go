"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "@/components/icons";
import type { Card as CardType, Rank, Suit } from "../../types";
import { ClientEvaluator } from "../../lib/clientEvaluator";
import { Card } from "../game/Card";

/**
 * MeldCheckDemo: a live, fully functional evaluation tray.
 * It runs the exact ClientEvaluator that the authoritative table uses
 * for declaration scoring, against a locally dealt practice hand.
 */

const SUITS: Suit[] = ["SPADES", "HEARTS", "DIAMONDS", "CLUBS"];
const RANKS: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

function buildDeck(): CardType[] {
  const deck: CardType[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `demo-${suit}-${rank}-${Math.random().toString(36).slice(2, 8)}`,
        suit,
        rank,
        isWildJoker: false,
        isPrintedJoker: false,
      });
    }
  }
  return deck;
}

function shuffle<T>(input: T[]): T[] {
  const arr = [...input];
  const buf = new Uint32Array(arr.length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = buf[i] % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function deal(): CardType[] {
  return shuffle(buildDeck()).slice(0, 7);
}

// Keep the server-rendered and first client-rendered markup identical. The
// interactive hand is randomized after hydration and whenever New Hand is used.
const INITIAL_TRAY: CardType[] = [
  { id: "demo-initial-spades-6", suit: "SPADES", rank: "6", isWildJoker: false, isPrintedJoker: false },
  { id: "demo-initial-hearts-7", suit: "HEARTS", rank: "7", isWildJoker: false, isPrintedJoker: false },
  { id: "demo-initial-clubs-8", suit: "CLUBS", rank: "8", isWildJoker: false, isPrintedJoker: false },
  { id: "demo-initial-diamonds-9", suit: "DIAMONDS", rank: "9", isWildJoker: false, isPrintedJoker: false },
  { id: "demo-initial-hearts-10", suit: "HEARTS", rank: "10", isWildJoker: false, isPrintedJoker: false },
  { id: "demo-initial-spades-j", suit: "SPADES", rank: "J", isWildJoker: false, isPrintedJoker: false },
  { id: "demo-initial-clubs-q", suit: "CLUBS", rank: "Q", isWildJoker: false, isPrintedJoker: false },
];

type EvalOutcome =
  | { kind: "idle" }
  | { kind: "result"; type: string; valid: boolean; reason?: string; points: number };

export const MeldCheckDemo: React.FC = () => {
  const [tray, setTray] = useState<CardType[]>(INITIAL_TRAY);
  const [selected, setSelected] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<EvalOutcome>({ kind: "idle" });

  useEffect(() => {
    setTray(deal());
  }, []);

  const selectedCards = useMemo(
    () => tray.filter((c) => selected.includes(c.id)),
    [tray, selected]
  );

  const toggleCard = useCallback((id: string) => {
    setOutcome({ kind: "idle" });
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const evaluate = useCallback(() => {
    if (selectedCards.length < 3) return;
    const result = ClientEvaluator.evaluateMeld(selectedCards);
    const points = selectedCards.reduce(
      (sum, c) => sum + ClientEvaluator.getCardPoints(c),
      0
    );
    setOutcome({
      kind: "result",
      type:
        result.type === "PURE_SEQUENCE"
          ? "Pure Sequence"
          : result.type === "IMPURE_SEQUENCE"
          ? "Impure Sequence"
          : result.type === "SET"
          ? "Set"
          : "Not a meld",
      valid: result.isValid,
      reason: result.reason,
      points,
    });
  }, [selectedCards]);

  const newHand = useCallback(() => {
    setTray(deal());
    setSelected([]);
    setOutcome({ kind: "idle" });
  }, []);

  const canEvaluate = selectedCards.length >= 3;

  return (
    <div className="hud-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-brass-bright">
            Live evaluator
          </p>
          <p className="text-xs text-ink-muted mt-0.5">
            The same engine that scores declarations at the table.
          </p>
        </div>
        <button
          type="button"
          onClick={newHand}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong text-[10px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink hover:border-brass-deep transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          New hand
        </button>
      </div>

      {/* Practice tray */}
      <div
        className="flex items-end justify-center gap-1.5 sm:gap-2 rounded-xl border border-line bg-felt-center px-2 py-3"
        aria-label="Practice cards"
      >
        {tray.map((card) => (
          <Card
            key={card.id}
            card={card}
            size="sm"
            isSelected={selected.includes(card.id)}
            onClick={() => toggleCard(card.id)}
          />
        ))}
      </div>

      <p className="text-[11px] text-ink-muted text-center">
        {selected.length === 0
          ? "Tap at least 3 cards, then check the meld."
          : `${selected.length} card${selected.length === 1 ? "" : "s"} selected`}
      </p>

      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={evaluate}
          disabled={!canEvaluate}
          className={`px-5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors ${
            canEvaluate
              ? "bg-brass text-canvas hover:bg-brass-bright"
              : "bg-surface-3 text-ink-muted cursor-not-allowed"
          }`}
        >
          Check Meld
        </button>
      </div>

      {/* Result readout */}
      <div
        aria-live="polite"
        className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
          outcome.kind === "idle"
            ? "border-line bg-surface"
            : outcome.valid
            ? "border-sage/60 bg-sage/10"
            : "border-clay/60 bg-clay/10"
        }`}
      >
        {outcome.kind === "idle" ? (
          <p className="text-[11px] text-ink-muted">
            A meld is a pure sequence, an impure sequence, or a set. Jokers may fill gaps in impure sequences and sets.
          </p>
        ) : (
          <div className="space-y-0.5">
            <p
              className={`text-[11px] font-black uppercase tracking-[0.18em] ${
                outcome.valid ? "text-sage-bright" : "text-clay-bright"
              }`}
            >
              {outcome.type}
            </p>
            <p className="text-[11px] text-ink-muted">
              {outcome.valid
                ? "Valid declaration material."
                : outcome.reason || "These cards do not form a meld."}
              {" "}Points at stake: {outcome.points}.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

