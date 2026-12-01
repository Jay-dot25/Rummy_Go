"use client";

import {
  Award,
  CheckCircle2,
  EyeOff,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/game/Card";
import {
  parseDragDataTransfer,
  RUMMY_DRAG_MIME,
  serializeDragItem,
  TableDragItem,
  TableDropZone,
} from "@/components/game/dragTypes";
import { MeldGroupView } from "@/components/game/MeldGroup";
import { ClientEvaluator } from "@/lib/clientEvaluator";
import {
  calculateLeastCountHandScore,
  getLeastCountCardPoints,
} from "@/lib/gameModes";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";
import { Card as CardType } from "@/types";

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

interface LeastCountRankCluster {
  rank: string;
  label: string;
  cards: CardType[];
  isPrintedJokerCluster: boolean;
  isWildCluster: boolean;
  pointsEach: number;
  matchesOpen: boolean;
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
    selectCardIds,
    clearSelection,
    groupSelectedCards,
    moveSelectedCardsToGroup,
    ungroupMeld,
    setShowDeclareModal,
  } = useGameStore();

  const trayRef = useRef<HTMLDivElement | null>(null);
  const [trayMetrics, setTrayMetrics] = useState<{
    width: number;
    cardWidth: number;
  }>({ width: 0, cardWidth: 54 });

  // Measure hand tray width & computed --cw card width via ResizeObserver so 13-14 cards
  // dynamically adapt overlap step without clipping on any viewport.
  useEffect(() => {
    const el = trayRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      let cw = 54;
      if (typeof window !== "undefined") {
        const probe = el.querySelector<HTMLElement>("[data-card-id], [data-lc-card-id]");
        if (probe) {
          const cardRect = probe.getBoundingClientRect();
          if (cardRect.width >= 28 && cardRect.width <= 120) {
            cw = cardRect.width;
          }
        } else {
          const cssCw = parseFloat(
            window.getComputedStyle(el).getPropertyValue("--cw")
          );
          if (!Number.isNaN(cssCw) && cssCw >= 28) {
            cw = cssCw;
          }
        }
      }
      setTrayMetrics((prev) =>
        Math.abs(prev.width - rect.width) < 1 &&
        Math.abs(prev.cardWidth - cw) < 1
          ? prev
          : { width: rect.width, cardWidth: cw }
      );
    };

    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [gameState?.players.length, handGroups.length, privateHand.length]);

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

  // Live hand cards
  const flatHandCards = useMemo(() => {
    if (isLeastCount) return privateHand;
    return handGroups.flat();
  }, [isLeastCount, privateHand, handGroups]);

  // Closed Joker 13-card unlock condition (cannot unlock while holding 14 cards)
  const totalHandCardCount = flatHandCards.length;
  const isHoldingFourteenCards = totalHandCardCount !== 13;

  // Least Count: live score + auto-grouped rank clusters + same-rank multi-select validation
  const leastCountScore = useMemo(() => {
    if (!isLeastCount) return 0;
    return calculateLeastCountHandScore(flatHandCards, gameState?.wildRank);
  }, [isLeastCount, flatHandCards, gameState?.wildRank]);

  const isLeastCountShowEligible = leastCountScore <= 5;
  const canCallLeastCountShow = isDiscardPhase && isLeastCountShowEligible;

  const leastCountClusters = useMemo<LeastCountRankCluster[]>(() => {
    if (!isLeastCount || flatHandCards.length === 0) return [];
    const order: string[] = [];
    const byRank = new Map<string, CardType[]>();
    for (const card of flatHandCards) {
      const key = card.rank;
      if (!byRank.has(key)) {
        order.push(key);
        byRank.set(key, []);
      }
      byRank.get(key)!.push(card);
    }

    const topOpenRank = gameState?.topDiscardCard?.rank;
    return order.map((rank) => {
      const cards = byRank.get(rank)!;
      const sample = cards[0];
      const isPrintedJokerCluster =
        sample.isPrintedJoker || rank === "PRINTED_JOKER";
      const isWildCluster =
        !isPrintedJokerCluster &&
        Boolean(
          sample.isWildJoker ||
            (gameState?.wildRank && rank === gameState.wildRank)
        );
      const label = isPrintedJokerCluster
        ? "★ JKR"
        : isWildCluster
        ? `${rank} ★`
        : rank;
      return {
        rank,
        label,
        cards,
        isPrintedJokerCluster,
        isWildCluster,
        pointsEach: getLeastCountCardPoints(sample, gameState?.wildRank),
        matchesOpen: Boolean(topOpenRank && topOpenRank === rank),
      };
    });
  }, [
    isLeastCount,
    flatHandCards,
    gameState?.topDiscardCard?.rank,
    gameState?.wildRank,
  ]);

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

  // RULE B: multi-card discard is ONLY allowed when the selected rank matches the
  // top Open Card. Otherwise the Discard button is disabled and drag-to-discard of
  // multiple cards is blocked — the player must discard exactly 1 card and draw.
  const leastCountMultiNonMatch = useMemo(
    () =>
      isLeastCount &&
      selectedCardIds.length > 1 &&
      leastCountSelectionValid &&
      !leastCountMatchesOpenRank,
    [
      isLeastCount,
      selectedCardIds.length,
      leastCountSelectionValid,
      leastCountMatchesOpenRank,
    ]
  );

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

  const isDrawDrag =
    activeDrag?.kind === "DRAW_CLOSED" || activeDrag?.kind === "DRAW_OPEN";
  const isHandDrag = activeDrag?.kind === "HAND_CARD";
  const draggingCardId =
    activeDrag?.kind === "HAND_CARD" ? activeDrag.cardId : null;
  const draggingCardIdsSet = useMemo(() => {
    if (activeDrag?.kind !== "HAND_CARD") return new Set<string>();
    return new Set(
      activeDrag.cardIds && activeDrag.cardIds.length > 0
        ? activeDrag.cardIds
        : [activeDrag.cardId]
    );
  }, [activeDrag]);

  const canSplitSelection =
    !isLeastCount &&
    selectedCardIds.length >= 1 &&
    selectedCardIds.length < totalHandCardCount;

  const showNewGroupZone =
    !isLeastCount && (isHandDrag || isDrawDrag || canSplitSelection);

  // Dynamic card overlap (step) computed from ResizeObserver container width
  const dynamicOverlapMarginPx = useMemo<number | undefined>(() => {
    const { width, cardWidth } = trayMetrics;
    if (width <= 0 || cardWidth <= 0) return undefined;

    const groupCount = isLeastCount
      ? leastCountClusters.length
      : handGroups.length;
    const totalCards = flatHandCards.length;
    const overlappedSlots = totalCards - groupCount;
    if (groupCount === 0 || overlappedSlots <= 0) return undefined;

    const trayHorizontalPadding = 20;
    const perGroupChrome = 18; // px-1.5 + inner px-0.5 + border
    const interGroupGap = 9;
    const extraNewGroupWidth = showNewGroupZone ? 86 : 0;

    const fixedWidth =
      trayHorizontalPadding +
      groupCount * (cardWidth + perGroupChrome) +
      Math.max(0, groupCount - 1) * interGroupGap +
      extraNewGroupWidth;

    const availableForSteps = width - fixedWidth;
    const minStep = Math.max(15, Math.round(cardWidth * 0.34));
    const maxStep = Math.round(cardWidth * 0.68);
    const rawStep = availableForSteps / overlappedSlots;
    const clampedStep = Math.max(minStep, Math.min(maxStep, Math.floor(rawStep)));

    return -(cardWidth - clampedStep);
  }, [
    trayMetrics,
    isLeastCount,
    leastCountClusters.length,
    handGroups.length,
    flatHandCards.length,
    showNewGroupZone,
  ]);

  const handleDiscardClick = () => {
    if (isLeastCount) {
      if (
        isDiscardPhase &&
        leastCountSelectionValid &&
        selectedCardIds.length >= 1 &&
        !leastCountMultiNonMatch
      ) {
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
      isHoldingFourteenCards ||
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

  const handleSelectLeastCountCluster = (clusterCards: CardType[]) => {
    if (shouldSuppressClick()) return;
    const ids = clusterCards.map((c) => c.id);
    const allAlreadySelected =
      ids.length === selectedCardIds.length &&
      ids.every((id) => selectedCardIds.includes(id));
    if (allAlreadySelected) {
      clearSelection();
    } else {
      selectCardIds(ids);
    }
  };

  const buildLeastCountDragItem = (card: CardType): TableDragItem => {
    const multiBlocked = selectedCardIds.length > 1 && leastCountMultiNonMatch;
    if (
      selectedCardIds.length > 1 &&
      leastCountSelectionValid &&
      !multiBlocked &&
      selectedCardIds.includes(card.id)
    ) {
      return {
        kind: "HAND_CARD",
        cardId: card.id,
        cardIds: [...selectedCardIds],
        card,
      };
    }
    return {
      kind: "HAND_CARD",
      cardId: card.id,
      cardIds: [card.id],
      card,
    };
  };

  const newGroupTargetIndex = handGroups.length;
  const isNewGroupTargeted =
    activeDrag !== null &&
    hoveredZone?.zone === "new-group" &&
    hoveredZone.groupIndex === newGroupTargetIndex;
  const isTrayDropTargeted =
    isDrawDrag &&
    (hoveredZone?.zone === "hand-tray" ||
      hoveredZone?.zone === "meld-group" ||
      hoveredZone?.zone === "new-group" ||
      hoveredZone?.zone === "lc-card" ||
      hoveredZone?.zone === "lc-cluster");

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
            disabled={
              !isDiscardPhase ||
              !leastCountSelectionValid ||
              leastCountMultiNonMatch
            }
            title={
              leastCountMultiNonMatch
                ? "Match Open Card to discard multiple"
                : selectedCardIds.length > 1 && !leastCountSelectionValid
                ? "Select cards of the exact same rank only"
                : leastCountMatchesOpenRank
                ? "Matches top Open Card — discard without drawing!"
                : "Discard selected card(s) or drag directly to Open Pile"
            }
            className={`px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-bold transition whitespace-nowrap ${
              isDiscardPhase && leastCountSelectionValid && !leastCountMultiNonMatch
                ? leastCountMatchesOpenRank
                  ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/30 animate-pulse"
                  : "bg-red-600 hover:bg-red-500 text-white shadow-md shadow-red-600/30"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            {leastCountMultiNonMatch
              ? "Match Open Card to discard multiple"
              : selectedCardIds.length > 1 && !leastCountSelectionValid
              ? "Same Rank Only"
              : leastCountMatchesOpenRank
              ? `Discard Match (${selectedCardIds.length}) ✓`
              : `Discard Selected (${selectedCardIds.length})`}
          </button>

          <button
            type="button"
            onClick={() => canCallLeastCountShow && onCallShow?.()}
            disabled={!canCallLeastCountShow}
            title={
              !isLeastCountShowEligible
                ? "Score must be ≤ 5 pts to Show"
                : !isDiscardPhase
                ? "You can call Show on your turn before discarding"
                : "Your score is ≤ 5 pts — reveal all hands and compare lowest score!"
            }
            className={`flex items-center gap-1 px-3 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-black uppercase tracking-wider transition whitespace-nowrap ${
              canCallLeastCountShow
                ? "bg-gradient-to-r from-emerald-300 via-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 shadow-lg shadow-amber-400/40 ring-2 ring-emerald-300/70 animate-pulse"
                : isLeastCountShowEligible
                ? "bg-amber-500/20 text-amber-200/80 border border-amber-400/40 cursor-not-allowed"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>SHOW</span>
          </button>

          <div className="h-4 w-px bg-white/15 hidden sm:block mobile-landscape:block" />

          {/* Live Least Count Hand Score + ≤ 5 pts Show Eligibility Hint */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg border text-[10px] sm:text-[11px] mobile-landscape:text-[9px] font-mono font-bold whitespace-nowrap ${
              isLeastCountShowEligible
                ? "bg-emerald-500/20 border-emerald-400/70 text-emerald-200"
                : "bg-slate-900/80 border-amber-400/35 text-amber-200"
            }`}
            title={
              isLeastCountShowEligible
                ? "Score is ≤ 5 pts — SHOW is unlocked on your turn!"
                : "Score must be ≤ 5 pts to Show (Jokers=0, Ace=1, 2–10=Face, J/Q/K=10)"
            }
          >
            <span>Score: {leastCountScore} pts</span>
            <span
              className={`font-sans text-[9px] mobile-landscape:text-[8px] font-bold px-1.5 py-0.5 rounded-full leading-none ${
                isLeastCountShowEligible
                  ? "bg-emerald-400/25 text-emerald-200"
                  : "bg-white/5 text-slate-400"
              }`}
            >
              {isLeastCountShowEligible ? "Show Ready ✓" : "≤ 5 pts to Show"}
            </span>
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

          <button
            type="button"
            onClick={groupSelectedCards}
            disabled={!canSplitSelection}
            title="Move selected card(s) into a new group"
            className={`flex items-center gap-1 px-2 py-1 mobile-landscape:px-1.5 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-bold transition whitespace-nowrap ${
              canSplitSelection
                ? "bg-sky-500/25 hover:bg-sky-500/35 text-sky-200 border border-sky-400/55 shadow-sm"
                : "bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed"
            }`}
          >
            <Scissors className="w-3 h-3 shrink-0" />
            <span>+ Split</span>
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

          {/* Closed Joker Mode: Show Pure Life to Unlock Joker button (ONLY enabled at 13 cards) */}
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
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleRequestJokerUnlockClick}
                    disabled={
                      !isPlaying ||
                      Boolean(myPlayer?.hasDropped) ||
                      isHoldingFourteenCards ||
                      selectedCardIds.length < 3
                    }
                    title={
                      isHoldingFourteenCards
                        ? "Discard down to 13 cards first to unlock the Joker"
                        : selectedCardIds.length < 3
                        ? "Select 3+ cards forming a Pure Sequence to unlock the Closed Joker"
                        : "Send selected Pure Sequence for verification to unlock Wildcard Joker"
                    }
                    className={`flex items-center gap-1 px-2.5 py-1 mobile-landscape:px-2 mobile-landscape:py-0.5 rounded-lg text-[10px] sm:text-[11px] mobile-landscape:text-[10px] font-extrabold transition whitespace-nowrap ${
                      isPlaying &&
                      !myPlayer?.hasDropped &&
                      !isHoldingFourteenCards &&
                      selectedCardIds.length >= 3
                        ? "bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/35 animate-pulse"
                        : "bg-amber-500/10 text-amber-200/60 border border-amber-400/25 cursor-not-allowed"
                    }`}
                  >
                    <KeyRound className="w-3 h-3 shrink-0" />
                    <span>Show Pure Life to Unlock Joker</span>
                  </button>
                  {isPlaying &&
                    !myPlayer?.hasDropped &&
                    totalHandCardCount === 14 && (
                      <span
                        className="hidden sm:inline-block mobile-landscape:hidden px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[9px] font-bold whitespace-nowrap"
                        title="Discard down to 13 cards first to unlock the Joker"
                      >
                        Discard to 13 cards first
                      </span>
                    )}
                </div>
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

      {/* Glassmorphic Hand Tray (ResizeObserver measures width for dynamic card overlap step) */}
      <div
        ref={trayRef}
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
            {isLeastCount
              ? "Drop Here to Draw"
              : "Drop Here or on a Group to Draw"}
          </div>
        )}

        {isLeastCount ? (
          leastCountClusters.length === 0 ? (
            <div className="h-20 sm:h-24 mobile-landscape:h-16 flex items-center justify-center text-xs text-slate-400">
              Waiting for 7-card Least Count deal...
            </div>
          ) : (
            <div className="flex items-end justify-center gap-2 sm:gap-2.5 mobile-landscape:gap-1.5 w-max mx-auto px-1.5 py-0.5">
              {leastCountClusters.map((cluster) => {
                const clusterCardIds = cluster.cards.map((c) => c.id);
                const isClusterAllSelected =
                  clusterCardIds.length > 0 &&
                  clusterCardIds.every((id) => selectedCardIds.includes(id));
                const isClusterHovered =
                  isHandDrag &&
                  hoveredZone?.zone === "lc-cluster" &&
                  hoveredZone.rank === cluster.rank;

                return (
                  <div
                    key={cluster.rank}
                    data-drop-zone="lc-cluster"
                    data-lc-rank={cluster.rank}
                    onDragOver={(e) => {
                      if (!isHandDrag && !isDrawDrag) return;
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = isDrawDrag ? "copy" : "move";
                      onHoverZone(
                        isDrawDrag
                          ? { zone: "hand-tray" }
                          : { zone: "lc-cluster", rank: cluster.rank }
                      );
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const item = parseDragDataTransfer(
                        e.dataTransfer,
                        activeDrag
                      );
                      if (item) {
                        if (item.kind === "HAND_CARD") {
                          onDropOnZone(item, {
                            zone: "lc-cluster",
                            rank: cluster.rank,
                          });
                        } else {
                          onDropOnZone(item, { zone: "hand-tray" });
                        }
                      }
                      onEndDrag();
                    }}
                    className={`flex flex-col items-center px-1.5 py-1 mobile-landscape:px-1 mobile-landscape:py-0.5 rounded-xl mobile-landscape:rounded-lg border transition-all shrink-0 ${
                      isClusterHovered
                        ? "bg-emerald-900/50 border-[#f6e09e] ring-2 ring-[#f6e09e]/60"
                        : cluster.matchesOpen && isDiscardPhase
                        ? "bg-emerald-950/55 border-emerald-400/55 shadow-[0_0_14px_rgba(52,211,153,0.2)]"
                        : cluster.cards.length > 1
                        ? "bg-slate-900/65 border-amber-400/30"
                        : "bg-slate-950/45 border-white/10"
                    }`}
                  >
                    {/* Clickable Rank & Count Pill */}
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectLeastCountCluster(cluster.cards)
                      }
                      title={
                        cluster.cards.length > 1
                          ? `Click to select all ${cluster.cards.length}× ${cluster.label} (${cluster.pointsEach} pts each) for multi-discard`
                          : `${cluster.label} — ${cluster.pointsEach} pts (click to select)`
                      }
                      className={`mb-0.5 flex items-center gap-1 px-2 py-0.5 mobile-landscape:px-1.5 rounded-full border text-[9px] sm:text-[10px] mobile-landscape:text-[8px] font-extrabold leading-none transition whitespace-nowrap ${
                        isClusterAllSelected
                          ? "bg-gradient-to-r from-[#f6e09e] to-[#d4af37] text-slate-950 border-amber-200 shadow"
                          : cluster.matchesOpen && isDiscardPhase
                          ? "bg-emerald-500/25 border-emerald-300/75 text-emerald-200 hover:bg-emerald-500/35"
                          : cluster.isPrintedJokerCluster ||
                            cluster.isWildCluster
                          ? "bg-amber-500/20 border-amber-400/55 text-amber-200 hover:bg-amber-500/30"
                          : cluster.cards.length > 1
                          ? "bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/30"
                          : "bg-slate-800/80 border-white/15 text-slate-300 hover:text-white"
                      }`}
                    >
                      <span>{cluster.label}</span>
                      {cluster.cards.length > 1 && (
                        <span className="opacity-90">
                          ×{cluster.cards.length}
                        </span>
                      )}
                      {cluster.matchesOpen && isDiscardPhase && (
                        <span className="text-[8px] uppercase">Match ✓</span>
                      )}
                    </button>

                    {/* Draggable Cards within the Rank Cluster */}
                    <div className="flex items-end px-0.5 pt-2.5 pb-0.5 mobile-landscape:pt-2 mobile-landscape:pb-0">
                      {cluster.cards.map((card, cardIdx) => {
                        const isSelected = selectedCardIds.includes(card.id);
                        const isBeingDragged = draggingCardIdsSet.has(card.id);
                        const isCardDropTarget =
                          draggingCardId !== null &&
                          draggingCardId !== card.id &&
                          hoveredZone?.zone === "lc-card" &&
                          hoveredZone.cardId === card.id;

                        const lcOverlapStyle =
                          cardIdx > 0 &&
                          typeof dynamicOverlapMarginPx === "number"
                            ? { marginLeft: `${dynamicOverlapMarginPx}px` }
                            : undefined;

                        return (
                          <div
                            key={card.id}
                            draggable
                            style={lcOverlapStyle}
                            data-drop-zone="lc-card"
                            data-lc-card-id={card.id}
                            data-lc-rank={cluster.rank}
                            onDragStart={(e) => {
                              const dragItem = buildLeastCountDragItem(card);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData(
                                RUMMY_DRAG_MIME,
                                serializeDragItem(dragItem)
                              );
                              e.dataTransfer.setData("text/plain", card.id);
                              onStartDrag(dragItem);
                            }}
                            onDragOver={(e) => {
                              if (!isHandDrag && !isDrawDrag) return;
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = isDrawDrag
                                ? "copy"
                                : "move";
                              onHoverZone(
                                isDrawDrag
                                  ? { zone: "hand-tray" }
                                  : { zone: "lc-card", cardId: card.id }
                              );
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const item = parseDragDataTransfer(
                                e.dataTransfer,
                                activeDrag
                              );
                              if (item) {
                                if (item.kind === "HAND_CARD") {
                                  onDropOnZone(item, {
                                    zone: "lc-card",
                                    cardId: card.id,
                                  });
                                } else {
                                  onDropOnZone(item, { zone: "hand-tray" });
                                }
                              }
                              onEndDrag();
                            }}
                            onDragEnd={onEndDrag}
                            onTouchStart={(e) =>
                              onTouchDragStart(e, buildLeastCountDragItem(card))
                            }
                            className={`relative z-10 hover:z-30 transition-all touch-pan-x ${
                              cardIdx > 0 &&
                              typeof dynamicOverlapMarginPx !== "number"
                                ? "-ml-3 sm:-ml-4 mobile-landscape:-ml-2.5"
                                : ""
                            } ${
                              isCardDropTarget
                                ? "pl-2 border-l-2 border-[#f6e09e]"
                                : ""
                            }`}
                          >
                            <Card
                              card={card}
                              size="hand"
                              isSelected={isSelected}
                              isDragging={isBeingDragged}
                              onClick={() => handleCardClick(card.id)}
                            />
                          </div>
                        );
                      })}
                    </div>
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
          <div className="flex items-end justify-center gap-1.5 sm:gap-2 mobile-landscape:gap-1.5 w-max mx-auto px-0.5">
            {handGroups.map((group, idx) => (
              <MeldGroupView
                key={idx}
                groupIndex={idx}
                cards={group}
                selectedCardIds={selectedCardIds}
                activeDrag={activeDrag}
                hoveredZone={hoveredZone}
                cardOverlapMarginPx={dynamicOverlapMarginPx}
                isDealingHand={isDealingHand}
                dealBatchKey={dealBatchKey}
                dealIndexOffset={groupCardOffsets[idx] ?? 0}
                onCardClick={handleCardClick}
                onMoveSelectedHere={() => moveSelectedCardsToGroup(idx)}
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

            {/* "+ Tap / Drop here for new group" Zone (clickable when cards selected, droppable when dragging) */}
            {showNewGroupZone && (
              <button
                type="button"
                data-drop-zone="new-group"
                data-group-index={newGroupTargetIndex}
                onClick={() => {
                  if (canSplitSelection) {
                    groupSelectedCards();
                  }
                }}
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
                title="Tap with selected cards or drop a card here to create a new group"
                className={`min-w-[74px] max-w-[88px] h-[calc(var(--ch,78px)+22px)] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1 px-1.5 text-center font-bold transition shrink-0 ${
                  isNewGroupTargeted
                    ? "border-[#f6e09e] bg-amber-500/25 text-[#f6e09e] scale-105 shadow-[0_0_16px_rgba(246,224,158,0.4)]"
                    : canSplitSelection
                    ? "border-[#f6e09e]/75 bg-amber-500/15 hover:bg-amber-500/25 text-[#f6e09e] cursor-pointer active:scale-95"
                    : "border-emerald-400/50 bg-emerald-950/40 text-emerald-300/80"
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[8px] sm:text-[9px] uppercase tracking-wider leading-tight">
                  Tap / Drop here for new group
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
