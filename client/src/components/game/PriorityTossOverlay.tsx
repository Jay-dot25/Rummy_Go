"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpDown, Crown, Layers, Sparkles } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/game/Card";
import { useGameStore } from "@/store/useGameStore";
import type { PriorityTossPlayer, PriorityTossResult } from "@/types";

type TossPhase = "fcfs" | "draw" | "priority";

const FCFS_PHASE_MS = 1150;
const DRAW_PHASE_MS = 1400;

const PHASE_STEPS: Array<{ id: TossPhase; label: string }> = [
  { id: "fcfs", label: "1 · FCFS Lineup" },
  { id: "draw", label: "2 · Card Draw" },
  { id: "priority", label: "3 · Priority Seats" },
];

function avatarColor(userId: string): string {
  const palette = [
    "from-amber-400 to-yellow-600",
    "from-emerald-400 to-teal-600",
    "from-sky-400 to-indigo-600",
    "from-rose-400 to-red-600",
    "from-violet-400 to-purple-600",
    "from-lime-400 to-green-600",
  ];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

const seatBadgeClass = (index: number): string => {
  if (index === 0)
    return "bg-gradient-to-r from-[#f6e09e] via-[#ffd700] to-[#d4af37] text-slate-950 ring-2 ring-amber-300/80 shadow-lg shadow-amber-500/40";
  if (index === 1)
    return "bg-gradient-to-r from-slate-100 via-slate-300 to-slate-400 text-slate-950 ring-1 ring-white/60";
  if (index === 2)
    return "bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 text-amber-100 ring-1 ring-amber-500/60";
  return "bg-slate-800 text-slate-200 border border-white/15";
};

export const PriorityTossOverlay: React.FC = () => {
  const priorityToss = useGameStore((s) => s.priorityToss);
  const gameState = useGameStore((s) => s.gameState);
  const [phase, setPhase] = useState<TossPhase>("fcfs");
  const [mountAt] = useState<number>(() => Date.now());

  // Drive the 3-phase sequence from mount time (syncs with the ~3.5s server toss window)
  useEffect(() => {
    const tick = () => {
      const elapsed = Date.now() - mountAt;
      if (elapsed < FCFS_PHASE_MS) {
        setPhase("fcfs");
      } else if (elapsed < FCFS_PHASE_MS + DRAW_PHASE_MS) {
        setPhase("draw");
      } else {
        setPhase("priority");
      }
    };
    tick();
    const interval = window.setInterval(tick, 80);
    return () => window.clearInterval(interval);
  }, [mountAt]);

  // Derive a resilient fallback from the broadcast state when the socket payload
  // hasn't arrived (e.g. late join / reconnect during the toss)
  const derived: PriorityTossResult | null = useMemo(() => {
    if (priorityToss && priorityToss.tossDraws.length > 0) {
      return priorityToss;
    }
    if (!gameState?.tossResults || gameState.tossResults.length === 0) {
      return null;
    }
    const playersById = new Map((gameState.players ?? []).map((p) => [p.id, p]));
    const priorityOrder: PriorityTossPlayer[] = gameState.tossResults.map((tr, idx) => {
      const pub = playersById.get(tr.playerId);
      return {
        userId: tr.playerId,
        username: tr.username,
        seatNumber: idx + 1,
        profileImage: pub?.profileImage,
      };
    });
    return {
      fcfsOrder: [...priorityOrder].sort((a, b) => a.userId.localeCompare(b.userId)),
      tossDraws: gameState.tossResults.map((tr) => ({
        userId: tr.playerId,
        username: tr.username,
        card: tr.card,
        rankValue: 0,
      })),
      priorityOrder,
    };
  }, [priorityToss, gameState]);

  const fcfsOrder = derived?.fcfsOrder ?? [];
  const priorityOrder = derived?.priorityOrder ?? [];
  const drawsByUser = useMemo(() => {
    const map = new Map<string, { card: PriorityTossResult["tossDraws"][number]["card"] }>();
    for (const draw of derived?.tossDraws ?? []) {
      map.set(draw.userId, { card: draw.card });
    }
    return map;
  }, [derived]);

  const visibleOrder = phase === "priority" ? priorityOrder : fcfsOrder;
  const fcfsSeatByUser = useMemo(() => {
    const map = new Map<string, number>();
    fcfsOrder.forEach((p, idx) => map.set(p.userId, idx + 1));
    return map;
  }, [fcfsOrder]);

  if (gameState?.status !== "TOSS") return null;

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 sm:gap-3 mobile-landscape:gap-1 px-2 sm:px-4 overflow-hidden select-none bg-[radial-gradient(ellipse_at_center,rgba(6,20,14,0.25)_0%,rgba(3,10,7,0.72)_100%)]">
      {/* Header */}
      <div className="flex flex-col items-center gap-0.5">
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/45">
          <Sparkles className="w-3.5 h-3.5 text-[#f6e09e]" />
          <span className="text-[10px] sm:text-[11px] mobile-landscape:text-[9px] font-black uppercase tracking-[0.32em] text-[#f6e09e]">
            Priority Toss
          </span>
        </div>
        <p className="text-[9px] sm:text-[10px] mobile-landscape:text-[8px] text-slate-300/90 font-medium">
          Highest draw takes Seat 1 &amp; plays first
        </p>
      </div>

      {/* Phase 1: Riffle-shuffling deck in the center */}
      <AnimatePresence>
        {phase === "fcfs" && (
          <motion.div
            key="riffle-deck"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.22 } }}
            className="relative flex items-center justify-center h-16 sm:h-20 mobile-landscape:h-12"
          >
            <motion.div
              className="absolute w-10 h-14 sm:w-12 sm:h-16 mobile-landscape:w-8 mobile-landscape:h-12 rounded-lg border border-[#f6e09e]/60 bg-gradient-to-br from-[#1b2a4a] via-[#141f36] to-[#0d1424] shadow-[0_0_18px_rgba(212,175,55,0.35)] flex items-center justify-center"
              animate={{ x: [-16, 0, -16], rotate: [-8, 0, -8] }}
              transition={{ duration: 0.62, repeat: Infinity, ease: "easeInOut" }}
            >
              <span className="text-[#f6e09e]/80 text-lg sm:text-xl mobile-landscape:text-base">◆</span>
            </motion.div>
            <motion.div
              className="absolute w-10 h-14 sm:w-12 sm:h-16 mobile-landscape:w-8 mobile-landscape:h-12 rounded-lg border border-[#f6e09e]/60 bg-gradient-to-br from-[#1b2a4a] via-[#141f36] to-[#0d1424] shadow-[0_0_18px_rgba(212,175,55,0.35)] flex items-center justify-center"
              animate={{ x: [16, 0, 16], rotate: [8, 0, 8] }}
              transition={{ duration: 0.62, repeat: Infinity, ease: "easeInOut" }}
            >
              <span className="text-[#f6e09e]/80 text-lg sm:text-xl mobile-landscape:text-base">◆</span>
            </motion.div>
            <div className="absolute -bottom-4 flex items-center gap-1 text-[8px] sm:text-[9px] font-bold uppercase tracking-widest text-amber-200/80">
              <Layers className="w-3 h-3" />
              Riffle Shuffle
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Players lineup — FCFS order; animates into priority order in Phase 3 */}
      <div className="flex items-end justify-center gap-2 sm:gap-4 mobile-landscape:gap-1.5 max-w-full overflow-x-auto pb-1 px-1">
        {visibleOrder.map((player) => {
          const isPriorityPhase = phase === "priority";
          const priorityIndex = priorityOrder.findIndex((p) => p.userId === player.userId);
          const displayIndex = isPriorityPhase ? priorityIndex : fcfsSeatByUser.get(player.userId)! - 1;
          const draw = drawsByUser.get(player.userId);
          const showCard = phase !== "fcfs" && Boolean(draw);
          const cardFlipDelay =
            phase === "draw"
              ? fcfsOrder.findIndex((p) => p.userId === player.userId) * 0.16
              : 0;

          return (
            <motion.div
              key={player.userId}
              layout
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="flex flex-col items-center gap-1 sm:gap-1.5 mobile-landscape:gap-0.5 shrink-0"
            >
              {/* Toss card slot (fixed height to avoid layout jump) */}
              <div className="h-16 sm:h-20 lg:h-24 mobile-landscape:h-12 flex items-center">
                {showCard && draw ? (
                  <motion.div
                    key={`card-${player.userId}-${phase}`}
                    initial={{ rotateY: 90, opacity: 0, scale: 0.6 }}
                    animate={{ rotateY: 0, opacity: 1, scale: 1 }}
                    transition={{
                      duration: 0.42,
                      delay: cardFlipDelay,
                      type: "spring",
                      stiffness: 320,
                      damping: 22,
                    }}
                    style={{ transformStyle: "preserve-3d" }}
                  >
                    <Card card={draw.card} size="sm" disabled />
                  </motion.div>
                ) : (
                  <div className="w-10 h-14 sm:w-11 sm:h-16 mobile-landscape:w-8 mobile-landscape:h-12 rounded-lg border border-[#f6e09e]/50 bg-gradient-to-br from-[#1b2a4a] via-[#141f36] to-[#0d1424] flex items-center justify-center shadow-md">
                    <span className="text-[#f6e09e]/70 text-sm sm:text-base mobile-landscape:text-xs">◆</span>
                  </div>
                )}
              </div>

              {/* Avatar */}
              <div
                className={`relative w-11 h-11 sm:w-14 sm:h-14 mobile-landscape:w-8 mobile-landscape:h-8 rounded-full bg-gradient-to-br ${avatarColor(
                  player.userId
                )} p-[2px] shadow-lg`}
              >
                {player.profileImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={player.profileImage}
                    alt={player.username}
                    className="w-full h-full rounded-full object-cover bg-slate-900"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-slate-900/80 flex items-center justify-center text-[11px] sm:text-sm mobile-landscape:text-[8px] font-black text-white">
                    {initials(player.username)}
                  </div>
                )}
                {/* Priority badge (Phase 3) / FCFS badge (Phase 1-2) */}
                <div
                  className={`absolute -top-1.5 -right-1.5 sm:-top-2 sm:-right-2 mobile-landscape:-top-1 mobile-landscape:-right-1 min-w-5 h-5 sm:min-w-6 sm:h-6 mobile-landscape:min-w-4 mobile-landscape:h-4 px-1 rounded-full flex items-center justify-center text-[8px] sm:text-[10px] mobile-landscape:text-[7px] font-black leading-none transition-all duration-300 ${
                    isPriorityPhase
                      ? seatBadgeClass(displayIndex)
                      : "bg-slate-800 text-slate-300 border border-white/20"
                  }`}
                >
                  {isPriorityPhase && displayIndex === 0 ? (
                    <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 mobile-landscape:w-2.5 mobile-landscape:h-2.5" />
                  ) : (
                    `#${displayIndex + 1}`
                  )}
                </div>
              </div>

              {/* Username */}
              <span className="text-[9px] sm:text-[11px] mobile-landscape:text-[8px] font-bold text-white max-w-[64px] sm:max-w-[84px] mobile-landscape:max-w-[52px] truncate">
                {player.username}
              </span>
              {isPriorityPhase && (
                <span
                  className={`text-[7px] sm:text-[8px] mobile-landscape:text-[6px] font-black uppercase tracking-wider leading-none ${
                    displayIndex === 0 ? "text-[#f6e09e]" : "text-slate-400"
                  }`}
                >
                  {displayIndex === 0 ? "Plays First" : `Seat ${displayIndex + 1}`}
                </span>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Phase caption */}
      <div className="flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-[9px] sm:text-[10px] mobile-landscape:text-[8px] text-slate-200">
        {phase === "fcfs" && (
          <>
            <Layers className="w-3 h-3 text-sky-300" />
            <span>FCFS — players seated in join order… drawing the toss deck</span>
          </>
        )}
        {phase === "draw" && (
          <>
            <Sparkles className="w-3 h-3 text-[#f6e09e]" />
            <span>Each player draws 1 face-up toss card!</span>
          </>
        )}
        {phase === "priority" && (
          <>
            <ArrowUpDown className="w-3 h-3 text-emerald-300" />
            <span>
              <strong className="text-[#f6e09e]">
                {priorityOrder[0]?.username ?? "Top draw"}
              </strong>{" "}
              draws highest — seats rearranged by priority!
            </span>
          </>
        )}
      </div>

      {/* Phase stepper */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {PHASE_STEPS.map((step) => {
          const stepIndex = PHASE_STEPS.findIndex((s) => s.id === step.id);
          const currentIndex = PHASE_STEPS.findIndex((s) => s.id === phase);
          const isActive = step.id === phase;
          const isDone = stepIndex < currentIndex;
          return (
            <div
              key={step.id}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-[7px] sm:text-[8px] mobile-landscape:text-[6px] font-bold uppercase tracking-wider transition-all duration-300 ${
                isActive
                  ? "bg-amber-500/25 border-amber-400/70 text-amber-200"
                  : isDone
                    ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                    : "bg-slate-900/60 border-white/10 text-slate-500"
              }`}
            >
              {step.label}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PriorityTossOverlay;
