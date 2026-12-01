"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  HelpCircle,
  Lock
} from "@/components/icons";
import React, { useEffect, useRef, useState } from "react";
import { Card } from "@/components/game/Card";
import {
  parseDragDataTransfer,
  RUMMY_DRAG_MIME,
  serializeDragItem,
  TableDragItem,
  TableDropZone,
} from "@/components/game/dragTypes";
import { formatModeShortLabel } from "@/lib/gameModes";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";
import { Suit } from "@/types";

interface DeckPilesProps {
  isShuffling: boolean;
  shuffleLabel: string;
  shuffleNonce: number;
  activeDrag: TableDragItem | null;
  hoveredZone: TableDropZone | null;
  shouldSuppressClick: () => boolean;
  onDraw: (source: "CLOSED" | "DISCARD") => void;
  onOpenDeclare: () => void;
  onStartDrag: (item: TableDragItem) => void;
  onEndDrag: () => void;
  onHoverZone: (zone: TableDropZone | null) => void;
  onDropOnZone: (item: TableDragItem, zone: TableDropZone) => void;
  onTouchDragStart: (e: React.TouchEvent, item: TableDragItem) => void;
}

const SUIT_GLYPH: Record<Suit, { symbol: string; color: string }> = {
  SPADES: { symbol: "♠", color: "text-ink" },
  CLUBS: { symbol: "♣", color: "text-ink" },
  HEARTS: { symbol: "♥", color: "text-clay-bright" },
  DIAMONDS: { symbol: "♦", color: "text-clay-bright" },
  JOKER: { symbol: "J", color: "text-brass-bright" },
};

const RIFFLE_CARDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Crisp Framer Motion Riffle Shuffle animation (~1.05s)
 */
const RiffleShuffleOverlay: React.FC<{
  label: string;
  shuffleNonce: number;
}> = ({ label, shuffleNonce }) => {
  return (
    <motion.div
      key={`shuffle-${shuffleNonce}`}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ duration: 0.16 }}
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-canvas/30-[1.5px] rounded-[inherit]"
    >
      <div className="relative w-44 h-28 sm:w-56 sm:h-32 mobile-landscape:w-36 mobile-landscape:h-20 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: [0, 0.25, 0.75, 0], scale: [0.7, 1.08, 1.18, 1.3] }}
          transition={{ duration: 1.05, times: [0, 0.35, 0.78, 1] }}
          className="absolute w-20 h-28 sm:w-24 sm:h-32 mobile-landscape:w-14 mobile-landscape:h-20 rounded-xl border-2 border-brass-bright shadow-[0_0_28px_rgba(246,224,158,0.65)]"
        />

        {RIFFLE_CARDS.map((idx) => {
          const isLeftHalf = idx % 2 === 0;
          const halfIndex = Math.floor(idx / 2);
          const splitX = isLeftHalf ? -46 - halfIndex * 1.5 : 46 + halfIndex * 1.5;
          const splitRot = isLeftHalf ? -10 - halfIndex : 10 + halfIndex;
          const archY = -14 - halfIndex * 2;
          const interleaveDelay = idx * 0.032;

          return (
            <motion.div
              key={idx}
              style={{ zIndex: 10 + idx }}
              initial={{ x: 0, y: -halfIndex * 1.2, rotate: 0, scale: 1 }}
              animate={{
                x: [0, splitX, splitX * 0.65, 0, 0],
                y: [
                  -halfIndex * 1.2,
                  -halfIndex * 1.5,
                  archY,
                  -idx * 0.6,
                  -idx * 0.4,
                ],
                rotate: [0, splitRot, splitRot * 0.35, 0, 0],
                scale: [1, 0.98, 1.04, 1, 1],
              }}
              transition={{
                duration: 0.78,
                delay: interleaveDelay,
                times: [0, 0.28, 0.56, 0.84, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="card-back absolute w-[var(--pw,68px)] h-[calc(var(--pw,68px)*1.42)] rounded-lg flex items-center justify-center shadow-xl"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
                className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brass-bright/90">
                <path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.9l-5.8 3.1 1.1-6.47-4.7-4.58 6.5-.95L12 2.6z" />
              </svg>
            </motion.div>
          );
        })}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-1 hud-pill px-3 py-1 rounded-full border border-brass-bright/50 text-brass-bright text-[10px] sm:text-xs mobile-landscape:text-[9px] font-bold tracking-wide shadow-lg"
      >
        {label}
      </motion.div>
    </motion.div>
  );
};

export const DeckPiles: React.FC<DeckPilesProps> = ({
  isShuffling,
  shuffleLabel,
  shuffleNonce,
  activeDrag,
  hoveredZone,
  shouldSuppressClick,
  onDraw,
  onOpenDeclare,
  onStartDrag,
  onEndDrag,
  onHoverZone,
  onDropOnZone,
  onTouchDragStart,
}) => {
  const user = useAuthStore((s) => s.user);
  const gameState = useGameStore((s) => s.gameState);
  const [recentHoverOpen, setRecentHoverOpen] = useState(false);
  const [recentTapOpen, setRecentTapOpen] = useState(false);
  const recentAnchorRef = useRef<HTMLDivElement | null>(null);

  // Close tapped Recent Discards popover when tapping anywhere outside
  useEffect(() => {
    if (!recentTapOpen) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      if (
        recentAnchorRef.current &&
        !recentAnchorRef.current.contains(e.target as Node)
      ) {
        setRecentTapOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
    };
  }, [recentTapOpen]);

  // Auto-dismiss popover when a drag starts
  useEffect(() => {
    if (activeDrag) {
      setRecentHoverOpen(false);
      setRecentTapOpen(false);
    }
  }, [activeDrag]);

  if (!gameState) return null;

  const gameMode = gameState.gameMode ?? "POOL_RUMMY";
  const isClosedJoker = gameMode === "CLOSED_JOKER";
  const isLeastCount = gameMode === "LEAST_COUNT";

  const isPlaying = gameState.status === "PLAYING";
  const isMyTurn = isPlaying && gameState.currentTurnPlayerId === user?.id;
  const isDrawPhase = isMyTurn && gameState.turnPhase === "DRAW";
  const isMustDrawPhase =
    isLeastCount && isMyTurn && gameState.turnPhase === "MUST_DRAW";
  const isDiscardPhase = isMyTurn && gameState.turnPhase === "DISCARD";
  const canDrawFromClosed = isDrawPhase || isMustDrawPhase;

  const topDiscard = gameState.topDiscardCard;
  const isTopDiscardJoker = Boolean(
    topDiscard &&
      (topDiscard.isPrintedJoker ||
        topDiscard.rank === "PRINTED_JOKER" ||
        topDiscard.isWildJoker ||
        (!gameState.wildJokerHidden &&
          gameState.wildRank &&
          topDiscard.rank === gameState.wildRank))
  );
  const canPickInitialOpenJoker = Boolean(
    gameState.isInitialOpenCard && (gameState.turnCount ?? 0) === 0
  );
  const isClosedJokerOpenPickupFree = Boolean(
    isClosedJoker && !gameState.jokerRevealedToAll
  );
  const isOpenJokerLocked = Boolean(
    !isLeastCount &&
      isTopDiscardJoker &&
      !canPickInitialOpenJoker &&
      !isClosedJokerOpenPickupFree
  );
  const canDrawFromOpen = Boolean(
    !isLeastCount && isDrawPhase && topDiscard && !isOpenJokerLocked
  );
  const canPickPreviousOpen = Boolean(
    isMustDrawPhase && gameState.previousOpenCard
  );

  const isDraggingHandCard = activeDrag?.kind === "HAND_CARD";
  const draggingCardCount =
    activeDrag?.kind === "HAND_CARD" &&
    activeDrag.cardIds &&
    activeDrag.cardIds.length > 0
      ? activeDrag.cardIds.length
      : 1;
  const draggingMatchesOpenInLeastCount = Boolean(
    isLeastCount &&
      activeDrag?.kind === "HAND_CARD" &&
      activeDrag.card &&
      topDiscard &&
      activeDrag.card.rank === topDiscard.rank
  );
  const isDiscardZoneActive = isDraggingHandCard && isDiscardPhase;
  const isDiscardZoneHovered =
    isDraggingHandCard && hoveredZone?.zone === "discard-pile";
  const isDeclareZoneHovered =
    !isLeastCount && isDraggingHandCard && hoveredZone?.zone === "declare-slot";

  const activePlayer = gameState.players.find(
    (p) => p.id === gameState.currentTurnPlayerId
  );

  const playerCount = gameState.players.length;
  const modeLabel = formatModeShortLabel(gameMode);
  const poolTarget = gameState.targetPoints ?? 101;

  // Format Wild display for top status pill: e.g. "7♥", "A-Joker", or "Closed"
  const wildDisplay = (() => {
    if (isClosedJoker && gameState.wildJokerHidden) {
      return { text: "Closed", isHidden: true, suitColor: "text-brass-bright" };
    }
    if (!gameState.wildJoker) return null;
    if (
      gameState.wildJoker.isPrintedJoker ||
      gameState.wildJoker.rank === "PRINTED_JOKER"
    ) {
      return { text: "A-Joker", isHidden: false, suitColor: "text-brass-bright" };
    }
    const glyph = SUIT_GLYPH[gameState.wildJoker.suit];
    return {
      text: `${gameState.wildJoker.rank}${glyph.symbol}`,
      isHidden: false,
      suitColor: glyph.color,
    };
  })();

  const recentDiscards = (gameState.recentDiscards ?? []).slice(-5).reverse();
  const isRecentPopoverOpen =
    !activeDrag && (recentHoverOpen || recentTapOpen) && recentDiscards.length > 0;

  // Dim piles subtly when not drawable (never dim Open Pile while discarding!)
  const closedDimmed = !canDrawFromClosed;
  const openDimmed = !canDrawFromOpen && !isDiscardPhase && !isDiscardZoneActive;

  return (
    <div className="relative flex flex-col items-center justify-center gap-1.5 sm:gap-2.5 mobile-landscape:gap-1 z-20 max-w-full w-full h-full">
      {/* Riffle Shuffle Overlay */}
      <AnimatePresence>
        {isShuffling && (
          <RiffleShuffleOverlay
            label={shuffleLabel}
            shuffleNonce={shuffleNonce}
          />
        )}
      </AnimatePresence>

      {/* Top Glassmorphic Table Info Pill: {GameMode} · Pool {101|201} · {N}P · Wild {Rank/Suit or Closed} */}
      <div className="hud-pill px-3 py-1 mobile-landscape:px-2.5 mobile-landscape:py-0.5 rounded-full flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] mobile-landscape:text-[9px] text-ink font-medium shadow max-w-full overflow-hidden">
        <span className="font-semibold text-brass-bright truncate">
          {modeLabel}
        </span>
        <span className="text-ink/30">·</span>
        <span className="whitespace-nowrap">Pool {poolTarget}</span>
        <span className="text-ink/30">·</span>
        <span className="whitespace-nowrap font-mono text-sage-bright/95">
          {playerCount}P
        </span>
        {wildDisplay && (
          <>
            <span className="text-ink/30">·</span>
            <span className="inline-flex items-center gap-1 font-bold whitespace-nowrap text-brass-bright">
              {wildDisplay.isHidden ? (
                <HelpCircle className="w-3 h-3 shrink-0" />
              ) : null}
              <span>
                Wild{" "}
                <span className={wildDisplay.suitColor}>
                  {wildDisplay.text}
                </span>
              </span>
            </span>
          </>
        )}
        <span className="hidden md:inline text-ink/30">·</span>
        <span className="hidden md:inline text-ink whitespace-nowrap">
          R{gameState.roundNumber}
        </span>
      </div>

      {/* Center Felt Piles */}
      <div className="flex items-center justify-center gap-6 sm:gap-10 lg:gap-12 mobile-landscape:gap-5 px-4 sm:px-6 mobile-landscape:px-3 py-1 sm:py-1.5 mobile-landscape:py-0.5">
        {/* COLUMN 1: CLOSED DECK */}
        <div className="relative flex flex-col items-center group pl-5 sm:pl-7 mobile-landscape:pl-4">
          {/* Wildcard Joker peeking sideways (-rotate-90) underneath Closed Deck */}
          <AnimatePresence mode="wait">
            {isClosedJoker && gameState.wildJokerHidden ? (
              <motion.div
                key="closed-joker-hidden"
                initial={{ opacity: 0.7, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ rotateY: 90, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="absolute -left-2 sm:-left-3 mobile-landscape:-left-1.5 top-2 mobile-landscape:top-1 -rotate-90 z-0 pointer-events-none"
                title="Wildcard Joker is hidden. Verify a Pure Sequence to unlock!"
              >
                <div className="relative">
                  <Card faceDown size="deck" disabled />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-lg sm:text-xl font-black text-brass-bright drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                      ?
                    </span>
                  </div>
                </div>
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-canvas/95 border border-brass/75 text-brass-bright text-[7px] sm:text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full shadow leading-none whitespace-nowrap">
                  ? Closed Joker
                </div>
              </motion.div>
            ) : gameState.wildJoker ? (
              <motion.div
                key={`wild-joker-${gameState.wildJoker.id}`}
                initial={{ rotateY: 90, opacity: 0.35, scale: 0.92 }}
                animate={{ rotateY: 0, opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
                className="absolute -left-2 sm:-left-3 mobile-landscape:-left-1.5 top-2 mobile-landscape:top-1 -rotate-90 z-0 pointer-events-none"
              >
                <Card card={gameState.wildJoker} size="deck" disabled />
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-brass text-canvas text-[7px] sm:text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full shadow leading-none whitespace-nowrap">
                  {isClosedJoker ? "Joker Unlocked" : "Joker"}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* 3D Stacked Closed Deck Layers */}
          <div className="relative z-10">
            <div className="absolute -top-1 -left-1 w-full h-full rounded-lg card-back opacity-50 pointer-events-none" />
            <div className="absolute -top-0.5 -left-0.5 w-full h-full rounded-lg card-back opacity-75 pointer-events-none" />

            <div
              draggable={canDrawFromClosed}
              onDragStart={(e) => {
                if (!canDrawFromClosed) {
                  e.preventDefault();
                  return;
                }
                const dragItem: TableDragItem = { kind: "DRAW_CLOSED" };
                e.dataTransfer.effectAllowed = "copy";
                e.dataTransfer.setData(
                  RUMMY_DRAG_MIME,
                  serializeDragItem(dragItem)
                );
                e.dataTransfer.setData("text/plain", "DRAW_CLOSED");
                onStartDrag(dragItem);
              }}
              onDragEnd={onEndDrag}
              onTouchStart={(e) => {
                if (canDrawFromClosed) {
                  onTouchDragStart(e, { kind: "DRAW_CLOSED" });
                }
              }}
              onClick={() => {
                if (shouldSuppressClick()) return;
                if (canDrawFromClosed) onDraw("CLOSED");
              }}
              className={`relative rounded-lg transition-all ${
                canDrawFromClosed
                  ? "cursor-grab active:cursor-grabbing touch-none can-draw ring-2 ring-[#f6e09e] "
                  : closedDimmed
                  ? "not-draw cursor-default"
                  : "cursor-default"
              } ${
                activeDrag?.kind === "DRAW_CLOSED"
                  ? "opacity-60 scale-95"
                  : ""
              }`}
              title={
                canDrawFromClosed
                  ? "Click or drag down to your hand to draw from Closed Deck"
                  : "Closed Deck"
              }
            >
              <Card faceDown size="deck" disabled={!canDrawFromClosed} />
              {/* Remaining Deck Count Badge */}
              <div className="absolute -top-2 -right-2 bg-canvas/95 text-brass-bright border border-brass-deep/60 text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-mono font-bold px-1.5 py-0.5 rounded-full shadow-lg leading-none pointer-events-none">
                {gameState.closedDeckCount}
              </div>
              {isMustDrawPhase && (
                <div className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded-full bg-brass text-canvas text-[7px] sm:text-[8px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg animate-pulse">
                  Draw Closed
                </div>
              )}
            </div>
          </div>

          <span className="mt-1.5 mobile-landscape:mt-1 text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-bold uppercase tracking-wider text-sage-bright/80 leading-none">
            Closed Deck
          </span>
        </div>

        {/* COLUMN 2: OPEN DISCARD PILE + RECENT DISCARDS POPOVER (↺) */}
        <div
          ref={recentAnchorRef}
          data-drop-zone="discard-pile"
          onDragOver={(e) => {
            if (!isDraggingHandCard) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = isDiscardPhase ? "move" : "none";
            onHoverZone({ zone: "discard-pile" });
          }}
          onDragLeave={(e) => {
            if (
              hoveredZone?.zone === "discard-pile" &&
              !e.currentTarget.contains(e.relatedTarget as Node | null)
            ) {
              onHoverZone(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const item = parseDragDataTransfer(e.dataTransfer, activeDrag);
            if (item && item.kind === "HAND_CARD") {
              onDropOnZone(item, { zone: "discard-pile" });
            }
            onEndDrag();
          }}
          className={`relative flex flex-col items-center rounded-xl p-1 -m-1 transition-all ${
            isDiscardZoneHovered && isDiscardPhase ? "scale-105" : ""
          }`}
        >
          {/* Floating "Drop to Discard" Hint when dragging a hand card over Open Pile */}
          {isDiscardZoneActive && (
            <div
              className={`pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg transition-all ${
                draggingMatchesOpenInLeastCount
                  ? isDiscardZoneHovered
                    ? "bg-sage text-canvas scale-110"
                    : "bg-sage/90 text-canvas"
                  : isDiscardZoneHovered
                  ? "bg-brass text-canvas scale-110"
                  : "bg-brass/85 text-canvas/90 opacity-90"
              }`}
            >
              {draggingMatchesOpenInLeastCount
                ? draggingCardCount > 1
                  ? `Drop Match (${draggingCardCount})`
                  : "Drop Match (No Draw!)"
                : draggingCardCount > 1
                ? `Drop to Discard (${draggingCardCount})`
                : "Drop to Discard"}
            </div>
          )}

          {/* Last 5 Discards Glass Popover (opens on hover OR tap of ↺ button, all viewports) */}
          <AnimatePresence>
            {isRecentPopoverOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.94 }}
                transition={{ duration: 0.16 }}
                onMouseEnter={() => setRecentHoverOpen(true)}
                onMouseLeave={() => setRecentHoverOpen(false)}
                className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-50 hud-panel rounded-xl px-2.5 py-2 border border-brass/45 shadow-2xl whitespace-nowrap"
              >
                <div className="text-[9px] uppercase tracking-wider font-bold text-brass-bright mb-1.5 text-center flex items-center justify-center gap-1">
                  <span>↺</span>
                  <span>Last {recentDiscards.length} Discards</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {recentDiscards.map((rc, i) => {
                    const glyph = SUIT_GLYPH[rc.suit];
                    return (
                      <span
                        key={`${rc.id}-${i}`}
                        className={`px-1.5 py-0.5 rounded-md bg-canvas/90 border text-[10px] sm:text-[11px] font-bold font-mono flex items-center gap-0.5 ${
                          i === 0
                            ? "border-brass-bright/80 text-ink shadow-[0_0_8px_rgba(246,224,158,0.28)]"
                            : "border-ink/15 text-ink"
                        }`}
                      >
                        <span>{rc.isPrintedJoker ? "JKR" : rc.rank}</span>
                        <span className={glyph.color}>{glyph.symbol}</span>
                      </span>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            draggable={canDrawFromOpen}
            onDragStart={(e) => {
              if (!canDrawFromOpen || !gameState.topDiscardCard) {
                e.preventDefault();
                return;
              }
              const dragItem: TableDragItem = {
                kind: "DRAW_OPEN",
                card: gameState.topDiscardCard,
              };
              e.dataTransfer.effectAllowed = "copy";
              e.dataTransfer.setData(
                RUMMY_DRAG_MIME,
                serializeDragItem(dragItem)
              );
              e.dataTransfer.setData("text/plain", "DRAW_OPEN");
              onStartDrag(dragItem);
            }}
            onDragEnd={onEndDrag}
            onTouchStart={(e) => {
              if (canDrawFromOpen && gameState.topDiscardCard) {
                onTouchDragStart(e, {
                  kind: "DRAW_OPEN",
                  card: gameState.topDiscardCard,
                });
              }
            }}
            onClick={() => {
              if (shouldSuppressClick()) return;
              if (canDrawFromOpen) {
                onDraw("DISCARD");
              }
            }}
            className={`relative z-10 rounded-lg transition-all ${
              isDiscardZoneHovered && isDiscardPhase
                ? "ring-4 ring-brass shadow-[0_0_28px_rgba(251,191,36,0.75)]"
                : isDiscardZoneActive
                ? "ring-2 ring-brass/30 shadow-[0_0_18px_rgba(251,191,36,0.4)]"
                : canDrawFromOpen
                ? "cursor-grab active:cursor-grabbing touch-none can-draw ring-2 ring-[#f6e09e] "
                : isDrawPhase && isOpenJokerLocked
                ? "cursor-not-allowed not-draw ring-1 ring-brass-deep/60"
                : openDimmed
                ? "not-draw cursor-default"
                : "cursor-default"
            } ${
              activeDrag?.kind === "DRAW_OPEN" ? "opacity-60 scale-95" : ""
            }`}
            title={
              isDiscardPhase
                ? "Drag a card from your hand here to discard"
                : isOpenJokerLocked
                ? "Cannot pick a Joker from the Open Pile"
                : canDrawFromOpen && isTopDiscardJoker && canPickInitialOpenJoker
                ? "First-Turn Open Joker: Click or drag to pick up on Turn 1!"
                : canDrawFromOpen
                ? "Click or drag down to your hand to draw from Open Pile"
                : "Open Discard Pile"
            }
          >
            <AnimatePresence mode="wait">
              {gameState.topDiscardCard ? (
                <motion.div
                  key={gameState.topDiscardCard.id}
                  initial={{ opacity: 0, y: -12, rotate: -5, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.9 }}
                  transition={{ type: "spring", stiffness: 380, damping: 26 }}
                >
                  <Card
                    card={gameState.topDiscardCard}
                    size="deck"
                    disabled={!canDrawFromOpen && !isDiscardZoneActive}
                  />
                </motion.div>
              ) : (
                <div className="w-[var(--pw,72px)] h-[calc(var(--pw,72px)*1.42)] rounded-lg border-2 border-dashed border-ink/20 bg-black/15 flex items-center justify-center text-ink-muted text-[9px] text-center px-1">
                  Open Pile
                </div>
              )}
            </AnimatePresence>

            {/* Lock Badge when Open Pile Joker is locked */}
            {isOpenJokerLocked && !isDiscardZoneActive && (
              <div
                className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-canvas/95 border border-brass/65 text-brass-bright text-[7px] sm:text-[8px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg"
                title="Cannot pick a Joker from the Open Pile"
              >
                <Lock className="w-2.5 h-2.5 shrink-0" />
                <span>Joker Locked</span>
              </div>
            )}

            {/* Indicator when Open Pile Joker is pickable */}
            {!isLeastCount &&
              isTopDiscardJoker &&
              (canPickInitialOpenJoker || isClosedJokerOpenPickupFree) &&
              !isDiscardZoneActive && (
                <div
                  className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-surface-2/95 border border-sage/75 text-sage-bright text-[7px] sm:text-[8px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg"
                  title={
                    isClosedJokerOpenPickupFree
                      ? "Open Pile Jokers are pickable until all players unlock the Closed Joker"
                      : "First player may pick the initial dealt open Joker on Turn 1"
                  }
                >
                  <span>
                    {isClosedJokerOpenPickupFree
                      ? "Open Joker"
                      : "1st Turn Joker"}
                  </span>
                </div>
              )}

            {/* Discard Count Badge (Top-Right) */}
            <div className="absolute -top-2 -right-2 bg-canvas/95 text-sage-bright border border-sage/45 text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-mono font-bold px-1.5 py-0.5 rounded-full shadow-lg leading-none pointer-events-none">
              {gameState.discardPileCount}
            </div>

            {/* Recent Discards History Button (↺) on Bottom-Right Corner of Open Pile (hover + tap) */}
            {recentDiscards.length > 0 && (
              <button
                type="button"
                aria-label="Show last 5 discards"
                title="Last 5 discards (hover or tap)"
                onMouseEnter={() => setRecentHoverOpen(true)}
                onMouseLeave={() => setRecentHoverOpen(false)}
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setRecentTapOpen((prev) => !prev);
                }}
                className={`absolute -bottom-2 -right-2 z-30 w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-black border shadow-lg transition active:scale-90 ${
                  isRecentPopoverOpen
                    ? "bg-brass text-canvas border-brass"
                    : "bg-canvas/95 hover:bg-surface-2 text-brass-bright border-brass/60"
                }`}
              >
                ↺
              </button>
            )}
          </div>

          <span className="mt-1.5 mobile-landscape:mt-1 text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-bold uppercase tracking-wider text-sage-bright/80 leading-none">
            Open Pile
          </span>
        </div>

        {/* COLUMN 3: LEAST COUNT "PREVIOUS OPEN CARD" OR RUMMY FINISH / DECLARE SLOT */}
        {isLeastCount ? (
          gameState.previousOpenCard && gameState.turnPhase === "MUST_DRAW" ? (
            <div className="relative flex flex-col items-center">
              <div
                draggable={canPickPreviousOpen}
                onDragStart={(e) => {
                  if (!canPickPreviousOpen || !gameState.previousOpenCard) {
                    e.preventDefault();
                    return;
                  }
                  const dragItem: TableDragItem = {
                    kind: "DRAW_OPEN",
                    card: gameState.previousOpenCard,
                  };
                  e.dataTransfer.effectAllowed = "copy";
                  e.dataTransfer.setData(
                    RUMMY_DRAG_MIME,
                    serializeDragItem(dragItem)
                  );
                  e.dataTransfer.setData("text/plain", "DRAW_OPEN");
                  onStartDrag(dragItem);
                }}
                onDragEnd={onEndDrag}
                onTouchStart={(e) => {
                  if (canPickPreviousOpen && gameState.previousOpenCard) {
                    onTouchDragStart(e, {
                      kind: "DRAW_OPEN",
                      card: gameState.previousOpenCard,
                    });
                  }
                }}
                onClick={() => {
                  if (shouldSuppressClick()) return;
                  if (canPickPreviousOpen) onDraw("DISCARD");
                }}
                className={`relative z-10 rounded-lg transition-all ${
                  canPickPreviousOpen
                    ? "cursor-grab active:cursor-grabbing touch-none can-draw ring-2 ring-[#f6e09e] "
                    : "not-draw cursor-default"
                } ${
                  activeDrag?.kind === "DRAW_OPEN" ? "opacity-60 scale-95" : ""
                }`}
                title={
                  canPickPreviousOpen
                    ? "Click or drag to your hand to pick up the previous Open Card (including Jokers!)"
                    : "Previous Open Card"
                }
              >
                <Card
                  card={gameState.previousOpenCard}
                  size="deck"
                  disabled={!canPickPreviousOpen}
                />
                {canPickPreviousOpen && (
                  <div className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded-full bg-sage text-canvas text-[7px] sm:text-[8px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg animate-pulse">
                    Pick Prev
                  </div>
                )}
              </div>
              <span className="mt-1.5 mobile-landscape:mt-1 text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-bold uppercase tracking-wider text-sage-bright leading-none">
                Prev Open
              </span>
            </div>
          ) : null
        ) : (
          <div
            data-drop-zone="declare-slot"
            onDragOver={(e) => {
              if (!isDraggingHandCard) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = isDiscardPhase ? "move" : "none";
              onHoverZone({ zone: "declare-slot" });
            }}
            onDragLeave={(e) => {
              if (
                hoveredZone?.zone === "declare-slot" &&
                !e.currentTarget.contains(e.relatedTarget as Node | null)
              ) {
                onHoverZone(null);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const item = parseDragDataTransfer(e.dataTransfer, activeDrag);
              if (item && item.kind === "HAND_CARD") {
                onDropOnZone(item, { zone: "declare-slot" });
              }
              onEndDrag();
            }}
            className="relative flex flex-col items-center"
          >
            {/* Floating "Drop to Declare" Hint when dragging a hand card over Declare Slot */}
            {isDraggingHandCard && isDiscardPhase && (
              <div
                className={`pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg transition-all ${
                  isDeclareZoneHovered
                    ? "bg-sage text-canvas scale-110"
                    : "bg-sage/85 text-canvas/90 opacity-90"
                }`}
              >
                Drop to Declare
              </div>
            )}

            <button
              type="button"
              onClick={() => isDiscardPhase && onOpenDeclare()}
              disabled={!isDiscardPhase && !isDraggingHandCard}
              className={`w-[var(--pw,72px)] h-[calc(var(--pw,72px)*1.42)] rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1 px-1 text-center transition-all ${
                isDeclareZoneHovered && isDiscardPhase
                  ? "border-sage-bright/70 bg-sage/30 text-sage-bright scale-105 ring-4 ring-sage/70 shadow-[0_0_28px_rgba(0,0,0,0.45)]"
                  : isDraggingHandCard && isDiscardPhase
                  ? "border-sage/80 bg-sage/15 text-sage-bright ring-2 ring-sage/50 shadow-[0_0_16px_rgba(0,0,0,0.45)]"
                  : isDeclareZoneHovered && !isDiscardPhase
                  ? "border-red-400/80 bg-clay/15 text-clay-bright"
                  : isDiscardPhase
                  ? "border-brass-bright bg-brass/15 hover:bg-brass/25 text-brass-bright cursor-pointer shadow-[0_0_20px_rgba(0,0,0,0.45)] "
                  : "border-brass-deep/35 bg-black/15 text-brass/55 cursor-not-allowed not-draw"
              }`}
              title={
                isDiscardPhase
                  ? "Click or drag your finish card here to declare"
                  : "Available after drawing a card on your turn"
              }
            >
              <Award className="w-4 h-4 sm:w-5 sm:h-5 mobile-landscape:w-3.5 mobile-landscape:h-3.5 shrink-0" />
              <span className="text-[8px] sm:text-[9px] mobile-landscape:text-[7px] font-extrabold uppercase tracking-wider leading-tight">
                {isDeclareZoneHovered && isDiscardPhase
                  ? "Drop Finish"
                  : "Finish Slot"}
              </span>
            </button>

            <span className="mt-1.5 mobile-landscape:mt-1 text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-bold uppercase tracking-wider text-brass-bright/75 leading-none">
              Declare
            </span>
          </div>
        )}
      </div>

      {/* Bottom Center Live Step Status Pill */}
      <div
        className={`hud-pill px-3.5 py-1 mobile-landscape:px-2.5 mobile-landscape:py-0.5 rounded-full text-[10px] sm:text-xs mobile-landscape:text-[9px] font-semibold flex items-center gap-1.5 shadow max-w-full truncate ${
          isMustDrawPhase
            ? "border-sage-bright/70/80 text-sage-bright"
            : isMyTurn
            ? "border-brass-bright/65 text-brass-bright"
            : "border-ink/10 text-ink"
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            isMustDrawPhase
              ? "bg-sage"
              : isMyTurn
              ? "bg-brass-bright animate-pulse"
              : "bg-sage"
          }`}
        />
        {isMustDrawPhase ? (
          <span className="truncate">
            Your turn · MUST_DRAW: Pick Closed Deck or Previous Open Card
          </span>
        ) : isLeastCount && isDiscardPhase ? (
          <span className="truncate">
            Your turn · Discard 1+ same-rank cards (match Open Card to skip draw) or SHOW
          </span>
        ) : isDrawPhase ? (
          <span className="truncate">
            Your turn · Step 1 of 2: Draw from Closed Deck or Open Pile
          </span>
        ) : isDiscardPhase ? (
          <span className="truncate">
            Your turn · Step 2 of 2: Select 1 card to Discard or Declare
          </span>
        ) : activePlayer ? (
          <span className="truncate">
            <strong className="text-ink">{activePlayer.username}</strong>&apos;s
            turn ·{" "}
            {gameState.turnPhase === "MUST_DRAW"
              ? "Must Draw"
              : gameState.turnPhase === "DRAW"
              ? "Drawing"
              : "Discarding"}
            ...
          </span>
        ) : (
          <span>Table Ready</span>
        )}
      </div>
    </div>
  );
};
