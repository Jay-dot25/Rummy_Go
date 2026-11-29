"use client";

import {
  Award,
  CheckCircle2,
  EyeOff,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import React, { useMemo } from "react";
import { Card } from "@/components/game/Card";
import {
  parseDragDataTransfer,
  TableDragItem,
  TableDropZone,
} from "@/components/game/dragTypes";
import { MeldGroupView } from "@/components/game/MeldGroup";
import { ClientEvaluator } from "@/lib/clientEvaluator";
import { calculateLeastCountHandScore } from "@/lib/gameModes";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";

interface CardHandProps {
  activeDrag: TableDragItem | null;
  hoveredZone: TableDropZone | null;
  isDealingHand: boolean;
  dealBatchKey: number;
  shouldSuppressClick: () => boolean;
  onDiscard: (cardId: string) => void;
  onDiscardCards?: (cardIds: string[]) => void;
  onCallShow?: () => void;
  onRequestJokerUnlock?: (cardIds: string[]) => void;
  onDeclare: (declareCardId?: string | null) => void;
  onDrop: () => void;
  onSort: (by: "SUIT" | "RANK") => void;
  onStartDrag: (item: TableDragItem) => void;
  onEndDrag: () => void;
  onHoverZone: (zone: TableDropZone | null) => void;
  onDropOnZone: (item: TableDragItem, zone: TableDropZone) => void;
  onTouchDragStart: (e: React.TouchEvent, item: TableDragItem) => void;
}

export const CardHand: React.FC<CardHandProps> = ({
  activeDrag,
  hoveredZone,
  isDealingHand,
  dealBatchKey,
  shouldSuppressClick,
  onDiscard,
  onDiscardCards,
  onCallShow,
  onRequestJokerUnlock,
  onDeclare,
  onDrop,
  onSort,
  onStartDrag,
  onEndDrag,
  onHoverZone,
  onDropOnZone,
  onTouchDragStart,
}) => {
  const user = useAuthStore((s) => s.user);
  const {
    gameState,
    privateHand,
    handGroups,
    selectedCardIds,
    jokerUnlockPending,
    toggleCardSelection,
    clearSelection,
    groupSelectedCards,
    ungroupMeld,
    setShowDeclareModal,
  } = useGameStore();

  const gameMode = gameState?.gameMode ?? "POOL_RUMMY";
  const isLeastCount = gameMode === "LEAST_COUNT";
  const isClosedJoker = gameMode === "CLOSED_JOKER";

  const isPlaying = gameState?.status === "PLAYING";
  const isMyTurn = isPlaying && gameState?.currentTurnPlayerId === user?.id;
  const isDiscardPhase = isMyTurn && gameState?.turnPhase === "DISCARD";
  const isDrawPhase = isMyTurn && gameState?.turnPhase === "DRAW";
  const isMustDrawPhase =
    isLeastCount && isMyTurn && gameState?.turnPhase === "MUST_DRAW";

  const myPlayer = gameState?.players.find((p) => p.id === user?.id);
  const hasUnlockedJoker = !isClosedJoker || !gameState?.wildJokerHidden;

  // Least Count live score + multi-select same-rank validation
  const flatHandCards = useMemo(() => {
    if (isLeastCount) return privateHand;
    return handGroups.flat();
  }, [isLeastCount, privateHand, handGroups]);

  const leastCountScore = useMemo(() => {
    if (!isLeastCount) return 0;
    return calculateLeastCountHandScore(flatHandCards, gameState?.wildRank);
  }, [isLeastCount, flatHandCards, gameState?.wildRank]);

  const selectedLeastCountCards = useMemo(() => {
    if (!isLeastCount || selectedCardIds.length === 0) return [];
    const byId = new Map(flatHandCards.map((c) => [c.id, c]));
    return selectedCardIds
      .map((id) => byId.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [isLeastCount, flatHandCards, selectedCardIds]);

  const leastCountSelectionValid = useMemo(() => {
    if (!isLeastCount || selectedLeastCountCards.length === 0) return false;
    const baseRank = selectedLeastCountCards[0].rank;
    return selectedLeastCountCards.every((c) => c.rank === baseRank);
  }, [isLeastCount, selectedLeastCountCards]);

  const leastCountMatchesOpenRank = useMemo(() => {
    if (
      !isLeastCount ||
      !leastCountSelectionValid ||
      selectedLeastCountCards.length === 0 ||
      !gameState?.topDiscardCard
    ) {
      return false;
    }
    return selectedLeastCountCards[0].rank === gameState.topDiscardCard.rank;
  }, [
    isLeastCount,
    leastCountSelectionValid,
    selectedLeastCountCards,
    gameState?.topDiscardCard,
  ]);

  const { liveDeadwoodPoints, hasFirstLife, hasSecondLife } = useMemo(() => {
    if (handGroups.length === 0) {
      return { liveDeadwoodPoints: 0, hasFirstLife: false, hasSecondLife: false };
    }
    const evaluated = handGroups.map((g) => ClientEvaluator.evaluateMeld(g));
    const pureCount = evaluated.filter(
      (e) => e.isValid && e.type === "PURE_SEQUENCE"
    ).length;
    const seqCount = evaluated.filter(
      (e) =>
        e.isValid &&
        (e.type === "PURE_SEQUENCE" || e.type === "IMPURE_SEQUENCE")
    ).length;
    return {
      liveDeadwoodPoints: ClientEvaluator.calculatePlayerScore(handGroups).points,
      hasFirstLife: pureCount >= 1,
      hasSecondLife: pureCount >= 1 && seqCount >= 2,
    };
  }, [handGroups]);

  // Compute cumulative card offset per meld group for staggered 13-card deal-in
  const groupCardOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 0;
    for (const g of handGroups) {
      offsets.push(running);
      running += g.length;
    }
    return offsets;
  }, [handGroups]);

  const handleDiscardClick = () => {
    if (isLeastCount) {
      if (isDiscardPhase && leastCountSelectionValid && selectedCardIds.length >= 1) {
        if (onDiscardCards) {
          onDiscardCards(selectedCardIds);
        } else if (selectedCardIds.length === 1) {
          onDiscard(selectedCardIds[0]);
        }
        clearSelection();
      }
      return;
    }
    if (selectedCardIds.length === 1 && isDiscardPhase) {
      const cardIdToDiscard = selectedCardIds[0];
      onDiscard(cardIdToDiscard);
      clearSelection();
    }
  };

  const handleRequestJokerUnlockClick = () => {
    if (
      !isClosedJoker ||
      hasUnlockedJoker ||
      jokerUnlockPending ||
      selectedCardIds.length < 3 ||
      !onRequestJokerUnlock
    ) {
      return;
    }
    onRequestJokerUnlock(selectedCardIds);
    clearSelection();
  };

  const handleDeclareClick = () => {
    const preselectedCardId =
      selectedCardIds.length === 1 && isDiscardPhase
        ? selectedCardIds[0]
        : null;
    setShowDeclareModal(true, preselectedCardId);
    onDeclare(preselectedCardId);
  };

  const handleCardClick = (cardId: string) => {
    if (shouldSuppressClick()) return;
    toggleCardSelection(cardId);
  };

  const isDrawDrag =
    activeDrag?.kind === "DRAW_CLOSED" || activeDrag?.kind === "DRAW_OPEN";
  const isHandDrag = activeDrag?.kind === "HAND_CARD";
  const newGroupTargetIndex = handGroups.length;
  const isNewGroupTargeted =
    activeDrag !== null &&
    hoveredZone?.zone === "new-group" &&
    hoveredZone.groupIndex === newGroupTargetIndex;
  const isTrayDropTargeted =
    isDrawDrag &&
    (hoveredZone?.zone === "hand-tray" ||
      hoveredZone?.zone === "meld-group" ||
      hoveredZone?.zone === "new-group");

  const handleTrayDragOver = (e: React.DragEvent) => {
    if (!isDrawDrag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!hoveredZone || hoveredZone.zone !== "meld-group") {
      onHoverZone({ zone: "hand-tray" });
    }
  };

  const handleTrayDrop = (e: React.DragEvent) => {
    if (!isDrawDrag) return;
    e.preventDefault();
    const item = parseDragDataTransfer(e.dataTransfer, activeDrag);
    if (item && (item.kind === "DRAW_CLOSED" || item.kind === "DRAW_OPEN")) {
      onDropOnZone(item, { zone: "hand-tray" });
    }
    onEndDrag();
  };

  return (
    <div className="w-full min-w-0 flex flex-col items-center gap-1.5 mobile-landscape:gap-0.5">
      {/* Compact Action Toolbar */}
      {isLeastCount ? (
        <div className="glass-panel flex flex-wrap mobile-landscape:flex-nowrap items-center justify-center gap-1 sm:gap-1.5 mobile-landscape:gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-xl mobile-landscape:rounded-lg max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => onSort("RANK")}
            className="flex items-center gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-semibold text-slate-200 border border-white/10 transition whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3 text-sky-300 shrink-0" />
            <span>Sort Rank</span>
          </button>

          <div className="h-4 w-px bg-white/15 hidden sm:block mobile-landscape:block" />

          <button
            type="button"
            onClick={handleDiscardClick}
            disabled={!isDiscardPhase || !leastCountSelectionValid}
            title={
              selectedCardIds.length > 1 && !leastCountSelectionValid
                ? "Select cards of the exact same rank only"
                : leastCountMatchesOpenRank
                ? "Matches top Open Card — discard without drawing!"
                : "Discard selected card(s)"
            }
            className={`px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-bold transition whitespace-nowrap ${
              isDiscardPhase && leastCountSelectionValid
                ? leastCountMatchesOpenRank
                  ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/30 animate-pulse"
                  : "bg-red-600 hover:bg-red-500 text-white shadow-md shadow-red-600/30"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            {selectedCardIds.length > 1 && !leastCountSelectionValid
              ? "Same Rank Only"
              : leastCountMatchesOpenRank
              ? `Discard Match (${selectedCardIds.length}) ✓`
              : `Discard Selected (${selectedCardIds.length})`}
          </button>

          <button
            type="button"
            onClick={() => isDiscardPhase && onCallShow?.()}
            disabled={!isDiscardPhase}
            title="Reveal all hands and compare lowest score"
            className={`flex items-center gap-1 px-3 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-black uppercase tracking-wider transition whitespace-nowrap ${
              isDiscardPhase
                ? "bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 shadow-md shadow-amber-500/30"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>SHOW</span>
          </button>

          <div className="h-4 w-px bg-white/15 hidden sm:block mobile-landscape:block" />

          {/* Live Least Count Hand Score */}
          <div
            className={`px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg border text-[10px] sm:text-[11px] mobile-landscape:text-[9px] font-mono font-bold whitespace-nowrap ${
              leastCountScore <= 10
                ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                : "bg-slate-900/80 border-amber-400/35 text-amber-200"
            }`}
            title="Live Least Count Score (Jokers=0, Ace=1, 2–10=Face, J/Q/K=10)"
          >
            Score: {leastCountScore} pts
          </div>

          {isMustDrawPhase && (
            <div className="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-300/70 text-emerald-200 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider animate-pulse whitespace-nowrap">
              Must Draw: Closed or Prev Open
            </div>
          )}
        </div>
      ) : (
        <div className="glass-panel flex flex-wrap mobile-landscape:flex-nowrap items-center justify-center gap-1 sm:gap-1.5 mobile-landscape:gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-xl mobile-landscape:rounded-lg max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => onSort("SUIT")}
            className="flex items-center gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-semibold text-slate-200 border border-white/10 transition whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3 text-amber-300 shrink-0" />
            <span>Sort Suit</span>
          </button>

          <button
            type="button"
            onClick={() => onSort("RANK")}
            className="flex items-center gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-semibold text-slate-200 border border-white/10 transition whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3 text-sky-300 shrink-0" />
            <span>Sort Rank</span>
          </button>

          <button
            type="button"
            onClick={groupSelectedCards}
            disabled={selectedCardIds.length < 2}
            className={`flex items-center gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-bold transition whitespace-nowrap ${
              selectedCardIds.length >= 2
                ? "bg-gradient-to-r from-[#f6e09e] to-[#d4af37] text-slate-950 shadow-md"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            <Layers className="w-3 h-3 shrink-0" />
            <span>Group ({selectedCardIds.length})</span>
          </button>

          <div className="h-4 w-px bg-white/15 hidden sm:block mobile-landscape:block" />

          <button
            type="button"
            onClick={handleDiscardClick}
            disabled={!isDiscardPhase || selectedCardIds.length !== 1}
            className={`px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-bold transition whitespace-nowrap ${
              isDiscardPhase && selectedCardIds.length === 1
                ? "bg-red-600 hover:bg-red-500 text-white shadow-md shadow-red-600/30 animate-pulse"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            Discard
          </button>

          <button
            type="button"
            onClick={handleDeclareClick}
            disabled={!isDiscardPhase}
            className={`flex items-center gap-1 px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-bold transition whitespace-nowrap ${
              isDiscardPhase
                ? "bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 shadow-md shadow-amber-500/25"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            <Award className="w-3 h-3 shrink-0" />
            <span>Declare</span>
          </button>

          <button
            type="button"
            onClick={onDrop}
            disabled={!isDrawPhase}
            className={`flex items-center gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-semibold transition whitespace-nowrap ${
              isDrawPhase
                ? "bg-slate-800/90 hover:bg-red-950/90 text-red-400 border border-red-500/35"
                : "bg-slate-800/40 text-slate-600 border border-white/5 cursor-not-allowed"
            }`}
          >
            <EyeOff className="w-3 h-3 shrink-0" />
            <span>Drop</span>
          </button>

          {/* Closed Joker Mode: Show Pure Life to Unlock Joker button / Unlocked status */}
          {isClosedJoker && (
            <>
              <div className="h-4 w-px bg-white/15 hidden sm:block mobile-landscape:block" />
              {hasUnlockedJoker ? (
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
                  <CheckCircle2 className="w-3 h-3 text-emerald-300 shrink-0" />
                  <span>Joker Unlocked</span>
                </div>
              ) : jokerUnlockPending ? (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[10px] sm:text-[11px] font-bold animate-pulse whitespace-nowrap">
                  <KeyRound className="w-3 h-3 shrink-0" />
                  <span>
                    Verifying ({jokerUnlockPending.verifierUsername})...
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRequestJokerUnlockClick}
                  disabled={
                    !isPlaying ||
                    Boolean(myPlayer?.hasDropped) ||
                    selectedCardIds.length < 3
                  }
                  title={
                    selectedCardIds.length < 3
                      ? "Select 3+ cards forming a Pure Sequence to unlock the Closed Joker"
                      : "Send selected Pure Sequence for verification to unlock Wildcard Joker"
                  }
                  className={`flex items-center gap-1 px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-extrabold transition whitespace-nowrap ${
                    isPlaying &&
                    !myPlayer?.hasDropped &&
                    selectedCardIds.length >= 3
                      ? "bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/35 animate-pulse"
                      : "bg-amber-500/10 text-amber-200/70 border border-amber-400/30 cursor-not-allowed"
                  }`}
                >
                  <KeyRound className="w-3 h-3 shrink-0" />
                  <span>Show Pure Life to Unlock Joker</span>
                </button>
              )}
            </>
          )}

          <div className="h-4 w-px bg-white/15 hidden sm:block mobile-landscape:block" />

          {/* Live 1st Life (Pure Seq) & 2nd Life (2nd Seq) Chips */}
          <div
            className={`px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg border text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-bold whitespace-nowrap transition ${
              hasFirstLife
                ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                : "bg-slate-900/75 border-white/15 text-slate-400"
            }`}
            title="1st Life: At least one valid Pure Sequence (no jokers)"
          >
            1st Life {hasFirstLife ? "✓" : "✗"}
          </div>

          <div
            className={`px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg border text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-bold whitespace-nowrap transition ${
              hasSecondLife
                ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                : "bg-slate-900/75 border-white/15 text-slate-400"
            }`}
            title="2nd Life: Second valid Sequence (Pure or Impure)"
          >
            2nd Life {hasSecondLife ? "✓" : "✗"}
          </div>

          {/* Live Deadwood Points Badge */}
          <div
            className={`px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg border text-[10px] sm:text-[11px] mobile-landscape:text-[9px] font-mono font-bold whitespace-nowrap ${
              liveDeadwoodPoints === 0
                ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                : "bg-slate-900/80 border-amber-400/30 text-amber-200"
            }`}
            title="Current deadwood score from your arranged groups"
          >
            Deadwood: {liveDeadwoodPoints} pts
          </div>
        </div>
      )}

      {/* Glassmorphic 13-Card Hand Tray (also accepts drag-to-draw drops from Closed Deck / Open Pile) */}
      <div
        data-drop-zone="hand-tray"
        onDragOver={handleTrayDragOver}
        onDrop={handleTrayDrop}
        className={`relative glass-panel w-full rounded-2xl mobile-landscape:rounded-xl px-2 py-1.5 mobile-landscape:px-1.5 mobile-landscape:py-1 overflow-x-auto overflow-y-visible transition-all ${
          isTrayDropTargeted
            ? "ring-2 ring-emerald-400 border-emerald-300 bg-emerald-950/55 shadow-[0_0_24px_rgba(52,211,153,0.35)]"
            : isDrawDrag
            ? "ring-1 ring-[#f6e09e]/70 border-[#f6e09e]/50"
            : ""
        }`}
      >
        {/* Drag-to-Draw Hint Banner */}
        {isDrawDrag && (
          <div className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-full bg-emerald-500/95 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-lg whitespace-nowrap">
            Drop Here or on a Group to Draw
          </div>
        )}

        {isLeastCount ? (
          flatHandCards.length === 0 ? (
            <div className="h-20 sm:h-24 mobile-landscape:h-16 flex items-center justify-center text-xs text-slate-400">
              Waiting for 7-card Least Count deal...
            </div>
          ) : (
            <div className="flex items-end justify-center gap-1.5 sm:gap-2.5 mobile-landscape:gap-1 w-max mx-auto px-2 py-1">
              {flatHandCards.map((card) => {
                const isSelected = selectedCardIds.includes(card.id);
                const matchesOpen =
                  Boolean(gameState?.topDiscardCard) &&
                  card.rank === gameState?.topDiscardCard?.rank;
                return (
                  <div
                    key={card.id}
                    className={`relative flex flex-col items-center transition-transform ${
                      isSelected ? "-translate-y-2.5" : ""
                    }`}
                  >
                    {matchesOpen && isDiscardPhase && (
                      <span className="mb-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 text-[8px] font-black uppercase tracking-wider leading-none">
                        Match
                      </span>
                    )}
                    <Card
                      card={card}
                      size="hand"
                      isSelected={isSelected}
                      onClick={() => handleCardClick(card.id)}
                    />
                  </div>
                );
              })}
            </div>
          )
        ) : handGroups.length === 0 ? (
          <div className="h-20 sm:h-24 mobile-landscape:h-16 flex items-center justify-center text-xs text-slate-400">
            Waiting for cards to be dealt...
          </div>
        ) : (
          <div className="flex items-end gap-2 sm:gap-2.5 mobile-landscape:gap-1.5 w-max mx-auto px-0.5">
            {handGroups.map((group, idx) => (
              <MeldGroupView
                key={idx}
                groupIndex={idx}
                cards={group}
                selectedCardIds={selectedCardIds}
                activeDrag={activeDrag}
                hoveredZone={hoveredZone}
                isDealingHand={isDealingHand}
                dealBatchKey={dealBatchKey}
                dealIndexOffset={groupCardOffsets[idx] ?? 0}
                onCardClick={handleCardClick}
                onUngroup={
                  handGroups.length > 1 ? () => ungroupMeld(idx) : undefined
                }
                onStartDrag={onStartDrag}
                onEndDrag={onEndDrag}
                onHoverZone={onHoverZone}
                onDropOnZone={onDropOnZone}
                onTouchDragStart={onTouchDragStart}
              />
            ))}

            {/* "+ New Group" Drop Zone shown while dragging a hand card or drawing a card */}
            {(isHandDrag || isDrawDrag) && (
              <div
                data-drop-zone="new-group"
                data-group-index={newGroupTargetIndex}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = isDrawDrag ? "copy" : "move";
                  onHoverZone({
                    zone: "new-group",
                    groupIndex: newGroupTargetIndex,
                  });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const item = parseDragDataTransfer(
                    e.dataTransfer,
                    activeDrag
                  );
                  if (item) {
                    onDropOnZone(item, {
                      zone: "new-group",
                      groupIndex: newGroupTargetIndex,
                    });
                  }
                  onEndDrag();
                }}
                className={`min-w-[68px] h-20 sm:h-24 mobile-landscape:min-w-[54px] mobile-landscape:h-16 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1 px-2 text-xs font-bold transition shrink-0 ${
                  isNewGroupTargeted
                    ? "border-[#f6e09e] bg-amber-500/25 text-[#f6e09e] scale-105 shadow-[0_0_16px_rgba(246,224,158,0.4)]"
                    : "border-emerald-400/50 bg-emerald-950/40 text-emerald-300/80"
                }`}
              >
                <Plus className="w-4 h-4" />
                <span className="text-[9px] uppercase tracking-wider text-center leading-tight">
                  + New Group
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
