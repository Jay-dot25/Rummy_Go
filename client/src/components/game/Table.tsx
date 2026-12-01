"use client";

import confetti from "canvas-confetti";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MoreVertical,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanFace,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/game/Card";
import { CardHand } from "@/components/game/CardHand";
import { DeckPiles } from "@/components/game/DeckPiles";
import { PriorityTossOverlay } from "@/components/game/PriorityTossOverlay";
import { DeclareModal } from "@/components/game/DeclareModal";
import {
  isSameDropZone,
  TableDragItem,
  TableDropZone,
} from "@/components/game/dragTypes";
import { RotateDeviceOverlay } from "@/components/game/RotateDeviceOverlay";
import { VideoErrorBoundary } from "@/components/video/VideoErrorBoundary";
import { useLiveKitMedia } from "@/components/video/VideoOverlay";
import {
  AttachableVideoTrack,
  getPlayerInitials,
  VideoTile,
} from "@/components/video/VideoTile";
import { useMobileFullscreenLandscape } from "@/hooks/useMobileFullscreenLandscape";
import { usePokerFaceMeter } from "@/hooks/usePokerFaceMeter";
import { ClientEvaluator } from "@/lib/clientEvaluator";
import {
  formatDeckCountLabel,
  formatTableModeSubtitle,
  getDeckCountForPlayerCount,
} from "@/lib/gameModes";
import { POKER_FACE_META } from "@/lib/pokerFace";
import {
  captureShowdownPolaroid,
  downloadShowdownPolaroid,
  shareShowdownPolaroid,
  ShowdownPolaroidResult,
} from "@/lib/showdownPolaroid";
import { soundEffects } from "@/lib/soundEffects";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";
import { useVideoStore } from "@/store/useVideoStore";
import {
  Card as CardType,
  FeltTheme,
  GameStatus,
  MeldType,
  PlayerPublicInfo,
  PokerFaceVibe,
  PublicGameState,
  Suit,
} from "@/types";

interface TableProps {
  roomCode: string;
  onDraw: (source: "CLOSED" | "DISCARD") => void;
  onDiscard: (cardId: string) => void;
  onDiscardCards?: (cardIds: string[]) => void;
  onCallShow?: () => void;
  onRequestJokerUnlock?: (cardIds: string[]) => void;
  onRespondJokerUnlock?: (requestId: string, decision: "ACCEPT" | "REJECT") => void;
  onDeclare: (melds: CardType[][], declareCardId: string) => void;
  onSubmitMelds: (melds: CardType[][]) => void;
  onSyncMelds?: (melds: CardType[][]) => void;
  onNextRound: () => void;
  onRestartMatch: () => void;
  onReturnToLobby: () => void;
  onDrop: () => void;
  onSort: (by: "SUIT" | "RANK") => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onSendPokerFace?: (vibe: PokerFaceVibe | null, confidence: number) => void;
  onExit: () => void;
}

const ACTION_SUIT_GLYPH: Record<Suit, string> = {
  SPADES: "♠",
  HEARTS: "♥",
  DIAMONDS: "♦",
  CLUBS: "♣",
  JOKER: "★",
};

function formatMoveFeedMessage(
  action: NonNullable<PublicGameState["lastAction"]>
): string {
  const cardLabel = action.card
    ? action.card.isPrintedJoker
      ? "Printed Joker"
      : `${action.card.rank}${ACTION_SUIT_GLYPH[action.card.suit]}`
    : "";

  switch (action.type) {
    case "DRAW_OPEN":
      return cardLabel
        ? `${action.username} picked ${cardLabel} from Open Pile`
        : `${action.username} picked from Open Pile`;
    case "DRAW_CLOSED":
      return `${action.username} drew from Closed Deck`;
    case "DISCARD":
      if (action.cards && action.cards.length > 1) {
        return `${action.username} discarded ${action.cards.length}× ${
          action.cards[0].isPrintedJoker ? "Joker" : action.cards[0].rank
        }`;
      }
      return cardLabel
        ? `${action.username} discarded ${cardLabel}`
        : `${action.username} discarded a card`;
    case "DROP":
      return `${action.username} dropped this round`;
    case "SKIP_OFFLINE":
      return `${action.username} skipped (Offline)`;
    case "DECLARE":
      return `${action.username} declared!`;
    case "SHOW":
      return `${action.username} called SHOW!`;
    case "UNLOCK_JOKER":
      return `${action.username} unlocked the Closed Joker!`;
    case "SUBMIT_MELDS":
      return `${action.username} submitted melds`;
    default:
      return `${action.username} made a move`;
  }
}

const QUICK_REACTIONS = ["🔥", "😂", "👏", "😱"] as const;

const FELT_THEMES: Array<{
  id: FeltTheme;
  name: string;
  swatch: string;
  desc: string;
}> = [
  {
    id: "emerald",
    name: "Emerald Classic",
    swatch: "from-[#116947] to-[#052619]",
    desc: "Signature luxury casino felt",
  },
  {
    id: "royal",
    name: "Royal Sapphire",
    swatch: "from-[#134e7a] to-[#061c30]",
    desc: "Deep sapphire velvet table",
  },
  {
    id: "burgundy",
    name: "Imperial Burgundy",
    swatch: "from-[#6b182c] to-[#26070f]",
    desc: "Warm VIP parlor crimson",
  },
];

/**
 * Arranges 1–5 opponents clockwise into the RummyGo Dynamic Video Ring:
 * - 2P (1 opp): 1 centered top tile
 * - 3P (2 opps): 2 side-by-side top tiles
 * - 4P (3 opps): 3 balanced top tiles
 * - 5P (4 opps): 2 top tiles + 2 flanking left/right tiles
 * - 6P (5 opps): 3 top tiles + 2 flanking left/right tiles
 */
function arrangeOpponentsForRing(opponents: PlayerPublicInfo[]): {
  top: PlayerPublicInfo[];
  left: PlayerPublicInfo | null;
  right: PlayerPublicInfo | null;
} {
  const list = opponents.slice(0, 5);
  if (list.length <= 3) {
    return { top: list, left: null, right: null };
  }
  if (list.length === 4) {
    return { left: list[0], top: [list[1], list[2]], right: list[3] };
  }
  return { left: list[0], top: [list[1], list[2], list[3]], right: list[4] };
}

function getMeldBadgeLabel(type: MeldType): {
  label: string;
  className: string;
} {
  switch (type) {
    case "PURE_SEQUENCE":
      return {
        label: "Pure Seq",
        className: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      };
    case "IMPURE_SEQUENCE":
      return {
        label: "Impure Seq",
        className: "bg-sky-500/20 text-sky-300 border-sky-500/40",
      };
    case "SET":
      return {
        label: "Set",
        className: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      };
    default:
      return {
        label: "Group",
        className: "bg-slate-800 text-slate-300 border-slate-700",
      };
  }
}

/**
 * Large live video preview inside the Click-to-Spotlight Opponent modal.
 */
const SpotlightVideoFeed: React.FC<{
  player: PlayerPublicInfo;
  videoTrack?: AttachableVideoTrack | null;
}> = ({ player, videoTrack }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const node = videoRef.current;
    if (!node || !videoTrack) return;
    videoTrack.attach(node);
    return () => {
      videoTrack.detach(node);
    };
  }, [videoTrack]);

  if (videoTrack) {
    return (
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="w-full h-full object-cover"
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_40%,#1e293b_0%,#0f172a_58%,#060a14_100%)] gap-2.5">
      <div className="w-16 h-16 rounded-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border-2 border-[#d4af37]/85 ring-4 ring-[#f6e09e]/20 shadow-[0_0_24px_rgba(212,175,55,0.3)] flex items-center justify-center">
        <span className="font-serif-luxury text-xl font-bold tracking-wider text-[#f6e09e]">
          {getPlayerInitials(player.username)}
        </span>
      </div>
      <span className="text-xs text-slate-400 font-medium">
        {player.connectionStatus === "DISCONNECTED"
          ? "Player Offline"
          : "Camera Off"}
      </span>
    </div>
  );
};

interface TableStageProps {
  turnProgress: number;
  displayedSeconds: number;
  isShowPhase: boolean;
  isShuffling: boolean;
  shuffleLabel: string;
  shuffleNonce: number;
  isDealingHand: boolean;
  dealBatchKey: number;
  canSubmitOpponentMelds: boolean;
  liveDeadwoodPreview: number | null;
  winnerPlayer?: PlayerPublicInfo;
  activeShowOpponents: PlayerPublicInfo[];
  submittedIds: Set<string>;
  onDrawWithSound: (source: "CLOSED" | "DISCARD") => void;
  onDiscardWithSound: (cardId: string) => void;
  onDiscardCardsWithSound?: (cardIds: string[]) => void;
  onCallShow?: () => void;
  onRequestJokerUnlock?: (cardIds: string[]) => void;
  onSubmitMelds: (melds: CardType[][]) => void;
  onDrop: () => void;
  onSort: (by: "SUIT" | "RANK") => void;
  onSendReaction: (emoji: string) => void;
  onSendPokerFace?: (vibe: PokerFaceVibe | null, confidence: number) => void;
  onOpenChat: () => void;
}

interface TouchDragTracker {
  item: TableDragItem;
  startX: number;
  startY: number;
  active: boolean;
}

function resolvePointDropZone(
  clientX: number,
  clientY: number,
  item: TableDragItem
): TableDropZone | null {
  const el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;

  if (item.kind === "HAND_CARD") {
    if (el.closest('[data-drop-zone="discard-pile"]')) {
      return { zone: "discard-pile" };
    }
    if (el.closest('[data-drop-zone="declare-slot"]')) {
      return { zone: "declare-slot" };
    }
  }

  const newGroupNode = el.closest('[data-drop-zone="new-group"]');
  if (newGroupNode) {
    const gStr = newGroupNode.getAttribute("data-group-index");
    if (gStr !== null) {
      const gIdx = parseInt(gStr, 10);
      if (!Number.isNaN(gIdx)) {
        return { zone: "new-group", groupIndex: gIdx };
      }
    }
  }

  if (item.kind === "HAND_CARD") {
    const lcCardNode = el.closest("[data-lc-card-id]");
    if (lcCardNode) {
      const lcCardId = lcCardNode.getAttribute("data-lc-card-id");
      if (lcCardId) {
        return { zone: "lc-card", cardId: lcCardId };
      }
    }

    const lcClusterNode = el.closest("[data-lc-rank]");
    if (lcClusterNode) {
      const lcRank = lcClusterNode.getAttribute("data-lc-rank");
      if (lcRank) {
        return { zone: "lc-cluster", rank: lcRank };
      }
    }

    const cardNode = el.closest("[data-card-index]");
    if (cardNode) {
      const gStr = cardNode.getAttribute("data-group-index");
      const cStr = cardNode.getAttribute("data-card-index");
      if (gStr !== null && cStr !== null) {
        const gIdx = parseInt(gStr, 10);
        const cIdx = parseInt(cStr, 10);
        if (!Number.isNaN(gIdx) && !Number.isNaN(cIdx)) {
          return { zone: "meld-group", groupIndex: gIdx, cardIndex: cIdx };
        }
      }
    }
  }

  const groupNode = el.closest('[data-drop-zone="meld-group"]');
  if (groupNode) {
    const gStr = groupNode.getAttribute("data-group-index");
    if (gStr !== null) {
      const gIdx = parseInt(gStr, 10);
      if (!Number.isNaN(gIdx)) {
        return { zone: "meld-group", groupIndex: gIdx };
      }
    }
  }

  if (
    (item.kind === "DRAW_CLOSED" || item.kind === "DRAW_OPEN") &&
    el.closest('[data-drop-zone="hand-tray"]')
  ) {
    return { zone: "hand-tray" };
  }

  return null;
}

/**
 * Inner RummyGo Table Stage rendered inside <VideoOverlay> so perimeter opponent
 * video tiles, bottom-left local video tile, and spotlight modal all read live
 * WebRTC streams from the single <LiveKitRoom> context.
 */
const TableStage: React.FC<TableStageProps> = ({
  turnProgress,
  displayedSeconds,
  isShowPhase,
  isShuffling,
  shuffleLabel,
  shuffleNonce,
  isDealingHand,
  dealBatchKey,
  canSubmitOpponentMelds,
  liveDeadwoodPreview,
  winnerPlayer,
  activeShowOpponents,
  submittedIds,
  onDrawWithSound,
  onDiscardWithSound,
  onDiscardCardsWithSound,
  onCallShow,
  onRequestJokerUnlock,
  onSubmitMelds,
  onDrop,
  onSort,
  onSendReaction,
  onSendPokerFace,
  onOpenChat,
}) => {
  const user = useAuthStore((s) => s.user);
  const {
    gameState,
    handGroups,
    unreadChatCount,
    activeReactions,
    pokerFaces,
    setPlayerPokerFace,
    clearPlayerPokerFace,
    clearSelection,
    moveCard,
    reorderLeastCountCard,
    reorderLeastCountCluster,
    setPendingDrawTargetGroup,
    setError,
    setShowDeclareModal,
  } = useGameStore();
  const {
    isMicMuted,
    isCameraOff,
    isCompactVideo,
    pokerFaceEnabled,
    micPermissionDenied,
    cameraPermissionDenied,
    mutedRemotePlayerIds,
    spotlightPlayerId,
    toggleMic,
    toggleCamera,
    toggleMuteRemotePlayer,
    setSpotlightPlayerId,
  } = useVideoStore();

  const { getPlayerMedia } = useLiveKitMedia();

  const currentUserId = user?.id ?? "";
  const isPlaying = gameState?.status === "PLAYING";
  const isMyTurn = isPlaying && gameState?.currentTurnPlayerId === currentUserId;
  const isDrawPhase =
    isMyTurn &&
    (gameState?.turnPhase === "DRAW" || gameState?.turnPhase === "MUST_DRAW");
  const isDiscardPhase = isMyTurn && gameState?.turnPhase === "DISCARD";

  // Unified Table-Wide Drag-and-Drop State (Desktop HTML5 + Mobile Touch)
  const [activeDrag, setActiveDrag] = useState<TableDragItem | null>(null);
  const [hoveredZone, setHoveredZone] = useState<TableDropZone | null>(null);
  const [touchGhost, setTouchGhost] = useState<{ x: number; y: number } | null>(
    null
  );

  const touchTrackerRef = useRef<TouchDragTracker | null>(null);
  const hoveredZoneRef = useRef<TableDropZone | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const dragToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTransientHint = useCallback(
    (msg: string) => {
      setError(msg);
      if (dragToastTimerRef.current) {
        clearTimeout(dragToastTimerRef.current);
      }
      dragToastTimerRef.current = setTimeout(() => {
        setError(null);
      }, 3200);
    },
    [setError]
  );

  const handleStartDrag = useCallback((item: TableDragItem) => {
    setActiveDrag(item);
  }, []);

  const handleHoverZone = useCallback((zone: TableDropZone | null) => {
    setHoveredZone((prev) => {
      if (isSameDropZone(prev, zone)) return prev;
      hoveredZoneRef.current = zone;
      return zone;
    });
  }, []);

  const handleEndDrag = useCallback(() => {
    touchTrackerRef.current = null;
    hoveredZoneRef.current = null;
    setActiveDrag(null);
    setHoveredZone(null);
    setTouchGhost(null);
  }, []);

  const shouldSuppressClick = useCallback(() => {
    return Date.now() < suppressClickUntilRef.current;
  }, []);

  const handleDropOnZone = useCallback(
    (item: TableDragItem, zone: TableDropZone) => {
      const isLeastCount = gameState?.gameMode === "LEAST_COUNT";

      if (item.kind === "HAND_CARD") {
        if (zone.zone === "discard-pile") {
          if (isDiscardPhase) {
            if (isLeastCount) {
              const idsToDiscard =
                item.cardIds && item.cardIds.length > 0
                  ? item.cardIds
                  : [item.cardId];
              // Rule B: a multi-card drag-to-discard is ONLY allowed when the
              // dragged rank matches the top Open Card — otherwise block it.
              const topOpenRank = gameState?.topDiscardCard?.rank;
              const dragMatchesOpen = Boolean(
                topOpenRank && item.card?.rank === topOpenRank
              );
              if (idsToDiscard.length > 1 && !dragMatchesOpen) {
                showTransientHint("Match Open Card to discard multiple");
                return;
              }
              if (onDiscardCardsWithSound) {
                onDiscardCardsWithSound(idsToDiscard);
              } else {
                onDiscardWithSound(item.cardId);
              }
            } else {
              onDiscardWithSound(item.cardId);
            }
            clearSelection();
          } else {
            showTransientHint(
              isLeastCount
                ? gameState?.turnPhase === "MUST_DRAW" && isMyTurn
                  ? "Draw a card from Closed Deck or Prev Open first."
                  : "Wait for your turn to discard onto the Open Pile."
                : "Draw a card on your turn before discarding to the Open Pile."
            );
          }
          return;
        }

        if (zone.zone === "declare-slot") {
          if (isLeastCount) return;
          if (isDiscardPhase) {
            setShowDeclareModal(true, item.cardId);
          } else {
            showTransientHint(
              "You can only declare during your Discard phase (with 14 cards)."
            );
          }
          return;
        }

        if (zone.zone === "lc-card") {
          reorderLeastCountCard(item.cardId, zone.cardId);
          return;
        }

        if (zone.zone === "lc-cluster") {
          reorderLeastCountCluster(item.cardId, zone.rank);
          return;
        }

        if (zone.zone === "meld-group") {
          moveCard(item.cardId, zone.groupIndex, zone.cardIndex);
          return;
        }

        if (zone.zone === "new-group") {
          moveCard(item.cardId, zone.groupIndex);
          return;
        }
        return;
      }

      if (item.kind === "DRAW_CLOSED" || item.kind === "DRAW_OPEN") {
        if (
          zone.zone === "hand-tray" ||
          zone.zone === "meld-group" ||
          zone.zone === "new-group" ||
          zone.zone === "lc-card" ||
          zone.zone === "lc-cluster"
        ) {
          if (!isDrawPhase) {
            showTransientHint("Wait for your Draw phase to draw a card.");
            return;
          }
          if (zone.zone === "meld-group" || zone.zone === "new-group") {
            setPendingDrawTargetGroup(zone.groupIndex);
          } else {
            setPendingDrawTargetGroup(null);
          }
          onDrawWithSound(item.kind === "DRAW_CLOSED" ? "CLOSED" : "DISCARD");
        }
      }
    },
    [
      gameState?.gameMode,
      gameState?.turnPhase,
      isMyTurn,
      isDiscardPhase,
      isDrawPhase,
      onDiscardWithSound,
      onDiscardCardsWithSound,
      onDrawWithSound,
      clearSelection,
      moveCard,
      reorderLeastCountCard,
      reorderLeastCountCluster,
      setPendingDrawTargetGroup,
      setShowDeclareModal,
      showTransientHint,
    ]
  );

  // Start a touch drag candidate (activates after 12px finger movement so taps keep working)
  const handleTouchDragStart = useCallback(
    (e: React.TouchEvent, item: TableDragItem) => {
      const touch = e.touches[0];
      if (!touch) return;
      touchTrackerRef.current = {
        item,
        startX: touch.clientX,
        startY: touch.clientY,
        active: false,
      };
    },
    []
  );

  // Global touch-drag tracker + safety cleanup (dragend / blur) so ghosts never stick
  useEffect(() => {
    const onWindowTouchMove = (e: TouchEvent) => {
      const tracker = touchTrackerRef.current;
      const touch = e.touches[0];
      if (!tracker || !touch) return;

      const dx = touch.clientX - tracker.startX;
      const dy = touch.clientY - tracker.startY;

      if (!tracker.active) {
        if (Math.hypot(dx, dy) < 12) return;
        tracker.active = true;
        setActiveDrag(tracker.item);
      }

      // Prevent browser scroll/overscroll while actively dragging across the table
      if (e.cancelable) {
        e.preventDefault();
      }

      setTouchGhost({ x: touch.clientX, y: touch.clientY });
      const resolved = resolvePointDropZone(
        touch.clientX,
        touch.clientY,
        tracker.item
      );
      handleHoverZone(resolved);
    };

    const finishTouchDrag = (commitDrop: boolean) => {
      const tracker = touchTrackerRef.current;
      if (!tracker) return;

      if (tracker.active) {
        suppressClickUntilRef.current = Date.now() + 260;
        const zone = hoveredZoneRef.current;
        if (commitDrop && zone) {
          handleDropOnZone(tracker.item, zone);
        }
      }
      handleEndDrag();
    };

    const onWindowTouchEnd = () => finishTouchDrag(true);
    const onWindowTouchCancel = () => finishTouchDrag(false);
    const onWindowCleanup = () => handleEndDrag();

    window.addEventListener("touchmove", onWindowTouchMove, { passive: false });
    window.addEventListener("touchend", onWindowTouchEnd);
    window.addEventListener("touchcancel", onWindowTouchCancel);
    window.addEventListener("dragend", onWindowCleanup);
    window.addEventListener("blur", onWindowCleanup);

    return () => {
      window.removeEventListener("touchmove", onWindowTouchMove);
      window.removeEventListener("touchend", onWindowTouchEnd);
      window.removeEventListener("touchcancel", onWindowTouchCancel);
      window.removeEventListener("dragend", onWindowCleanup);
      window.removeEventListener("blur", onWindowCleanup);
      if (dragToastTimerRef.current) {
        clearTimeout(dragToastTimerRef.current);
      }
    };
  }, [handleDropOnZone, handleEndDrag, handleHoverZone]);

  // Sort players by seatNumber and rotate so opponents sit clockwise after local player
  const { selfPlayer, ringOpponents } = useMemo(() => {
    if (!gameState) {
      return {
        selfPlayer: undefined,
        ringOpponents: { top: [] as PlayerPublicInfo[], left: null as PlayerPublicInfo | null, right: null as PlayerPublicInfo | null },
      };
    }
    const sorted = [...gameState.players].sort(
      (a, b) => a.seatNumber - b.seatNumber
    );
    const selfIdx = sorted.findIndex((p) => p.id === currentUserId);
    const self = selfIdx >= 0 ? sorted[selfIdx] : undefined;
    const rotatedOpponents =
      selfIdx >= 0
        ? [...sorted.slice(selfIdx + 1), ...sorted.slice(0, selfIdx)]
        : sorted.filter((p) => p.id !== currentUserId);

    return {
      selfPlayer: self,
      ringOpponents: arrangeOpponentsForRing(rotatedOpponents),
    };
  }, [gameState, currentUserId]);

  const spotlightPlayer = useMemo(() => {
    if (!spotlightPlayerId || !gameState) return null;
    return gameState.players.find((p) => p.id === spotlightPlayerId) ?? null;
  }, [spotlightPlayerId, gameState]);

  const spotlightMedia = spotlightPlayer
    ? getPlayerMedia(spotlightPlayer.id, spotlightPlayer.id === currentUserId)
    : null;
  const isSpotlightMutedLocally = Boolean(
    spotlightPlayer && mutedRemotePlayerIds.includes(spotlightPlayer.id)
  );

  const selfMedia = selfPlayer
    ? getPlayerMedia(selfPlayer.id, true)
    : undefined;

  const [localVideoEl, setLocalVideoEl] = useState<HTMLVideoElement | null>(
    null
  );
  const handleLocalVideoElementChange = useCallback(
    (el: HTMLVideoElement | null) => {
      setLocalVideoEl(el);
    },
    []
  );

  const isLocalCameraLive = Boolean(
    selfMedia?.videoTrack && !isCameraOff && !cameraPermissionDenied
  );

  const handleLocalPokerFaceChange = useCallback(
    (vibe: PokerFaceVibe | null, confidence: number) => {
      if (currentUserId) {
        setPlayerPokerFace(currentUserId, vibe, confidence);
      }
      onSendPokerFace?.(vibe, confidence);
    },
    [currentUserId, setPlayerPokerFace, onSendPokerFace]
  );

  usePokerFaceMeter({
    videoElement: localVideoEl,
    enabled: pokerFaceEnabled,
    isCameraActive: isLocalCameraLive,
    onVibeChange: handleLocalPokerFaceChange,
  });

  // Clear stored pokerFace entry automatically when any remote player's camera turns off
  useEffect(() => {
    if (!gameState) return;
    for (const p of gameState.players) {
      if (p.id === currentUserId) continue;
      if (!pokerFaces[p.id]) continue;
      const media = getPlayerMedia(p.id, false);
      if (!media.videoTrack || p.connectionStatus === "DISCONNECTED") {
        clearPlayerPokerFace(p.id);
      }
    }
  }, [gameState, currentUserId, pokerFaces, getPlayerMedia, clearPlayerPokerFace]);

  const turnResetKey = `${gameState?.roundNumber ?? 0}-${
    gameState?.currentTurnPlayerId ?? ""
  }-${gameState?.turnEndsAt ?? 0}`;

  const renderOpponentTile = (
    player: PlayerPublicInfo,
    placement: "top" | "left" | "right"
  ) => {
    const media = getPlayerMedia(player.id, false);
    const isLocallyMuted = mutedRemotePlayerIds.includes(player.id);
    const playerReactions = activeReactions.filter(
      (r) => r.playerId === player.id
    );
    return (
      <VideoTile
        key={player.id}
        player={player}
        isSelf={false}
        seatPlacement={placement}
        bubblePlacement={placement === "top" ? "bottom" : "top"}
        videoTrack={media.videoTrack}
        isMuted={media.isMuted}
        isLocallyMuted={isLocallyMuted}
        isSpeaking={media.isSpeaking}
        cameraLabel={media.cameraLabel}
        turnProgress={player.isCurrentTurn ? turnProgress : 1}
        turnSecondsRemaining={
          player.isCurrentTurn ? displayedSeconds : undefined
        }
        turnResetKey={player.isCurrentTurn ? turnResetKey : undefined}
        reactions={playerReactions}
        pokerFace={media.videoTrack ? pokerFaces[player.id] ?? null : null}
        onSpotlight={() => setSpotlightPlayerId(player.id)}
      />
    );
  };

  return (
    <>
      {/* Floating Touch-Drag Ghost Preview (strictly pointer-events-none so elementFromPoint hits drop zones) */}
      {touchGhost && activeDrag && (
        <div
          style={{
            left: touchGhost.x,
            top: touchGhost.y - 44,
          }}
          className="fixed z-[60] -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center gap-1"
        >
          {activeDrag.kind === "DRAW_CLOSED" ? (
            <Card faceDown size="sm" disabled className="shadow-2xl scale-105" />
          ) : activeDrag.card ? (
            <Card
              card={activeDrag.card}
              size="sm"
              disabled
              className="shadow-2xl ring-2 ring-[#f6e09e] scale-105"
            />
          ) : null}
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shadow-lg whitespace-nowrap ${
              hoveredZone?.zone === "discard-pile"
                ? "bg-amber-400 text-slate-950"
                : hoveredZone?.zone === "declare-slot"
                ? "bg-emerald-400 text-slate-950"
                : activeDrag.kind !== "HAND_CARD"
                ? "bg-emerald-400 text-slate-950"
                : "bg-[#f6e09e] text-slate-950"
            }`}
          >
            {hoveredZone?.zone === "discard-pile"
              ? activeDrag.kind === "HAND_CARD" &&
                activeDrag.cardIds &&
                activeDrag.cardIds.length > 1
                ? `Drop to Discard (${activeDrag.cardIds.length})`
                : "Drop to Discard"
              : hoveredZone?.zone === "declare-slot"
              ? "Drop to Declare"
              : activeDrag.kind === "DRAW_CLOSED"
              ? "Draw Closed Deck"
              : activeDrag.kind === "DRAW_OPEN"
              ? "Draw Open Card"
              : activeDrag.kind === "HAND_CARD" &&
                activeDrag.cardIds &&
                activeDrag.cardIds.length > 1
              ? `Moving ${activeDrag.cardIds.length} Cards`
              : "Moving Card"}
          </span>
        </div>
      )}

      {/* BAND 2: 3-COLUMN x 2-ROW CSS GRID ARENA (#arena) + DYNAMIC 2P–6P VIDEO RING + OVAL FELT TABLE */}
      <main id="arena" className="relative">
        {/* TOP OPPONENT ROW (spans 1 / 1 / 2 / 4: 1 tile for 2P; 2 for 3P/5P; 3 for 4P/6P) */}
        {ringOpponents.top.length > 0 && (
          <div id="topRow">
            {ringOpponents.top.map((opp) => renderOpponentTile(opp, "top"))}
          </div>
        )}

        {/* LEFT FLANK SLOT (2 / 1: renders automatically for 5P & 6P) */}
        {ringOpponents.left && (
          <div id="leftSlot">
            {renderOpponentTile(ringOpponents.left, "left")}
          </div>
        )}

        {/* CENTER FELT TABLE WRAPPER (2 / 2: 3-layer .t-outer -> .t-rail -> .t-felt frame) */}
        <div id="tableWrap">
          <div className="t-outer rummy-table-outer w-full max-w-[940px] h-full max-h-[420px] mobile-landscape:max-h-full rounded-[72px] sm:rounded-[140px] mobile-landscape:rounded-[52px] p-1.5 sm:p-2.5 mobile-landscape:p-1 flex items-center justify-center">
            <div className="t-rail rummy-table-rail w-full h-full rounded-[64px] sm:rounded-[130px] mobile-landscape:rounded-[46px] p-1.5 sm:p-2 mobile-landscape:p-1 flex items-center justify-center">
              <div className="t-felt rummy-felt w-full h-full rounded-[58px] sm:rounded-[120px] mobile-landscape:rounded-[40px] flex flex-col items-center justify-center overflow-hidden px-3 sm:px-8 py-1.5 sm:py-2 mobile-landscape:py-1 relative">
                {/* Gold Inner Decorative Ring */}
                <div className="rummy-felt-inner-ring" />

                {/* Faint Luxury Serif RummyGo Watermark */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-[0.07] select-none">
                  <span className="font-serif-luxury text-3xl sm:text-5xl lg:text-6xl mobile-landscape:text-2xl font-bold tracking-[0.22em] text-[#f6e09e]">
                    RummyGo
                  </span>
                  <span className="text-[9px] sm:text-xs tracking-[0.34em] uppercase text-[#f6e09e] mt-1">
                    {formatTableModeSubtitle(
                      gameState?.gameMode,
                      gameState?.targetPoints ?? 101
                    )}
                  </span>
                </div>

                {/* Center Interactive Content: SHOW Meld Submission OR DeckPiles / TOSS Banner */}
                {isShowPhase && gameState ? (
                  <div className="w-full max-w-2xl max-h-full overflow-y-auto glass-panel border border-amber-400/50 rounded-2xl p-3 sm:p-4 mobile-landscape:p-2 shadow-2xl space-y-2.5 z-20">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-[#f6e09e] shrink-0" />
                        <div>
                          <h3 className="text-xs sm:text-sm font-black text-[#f6e09e] leading-tight">
                            Show Phase — {winnerPlayer?.username || "Winner"}{" "}
                            Declared!
                          </h3>
                          <p className="text-[10px] sm:text-[11px] text-slate-300">
                            Arrange your groups below and submit melds to minimize
                            deadwood.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-mono font-bold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{displayedSeconds}s</span>
                      </div>
                    </div>

                    {gameState.winnerMelds && gameState.winnerMelds.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          {winnerPlayer?.username || "Winner"}&apos;s Winning
                          Melds
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {gameState.winnerMelds.map((meld, idx) => {
                            const evalRes = ClientEvaluator.evaluateMeld(meld);
                            const badge = getMeldBadgeLabel(evalRes.type);
                            return (
                              <div
                                key={idx}
                                className="flex flex-col items-center gap-1 bg-slate-950/75 border border-white/10 rounded-xl p-1.5"
                              >
                                <span
                                  className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                                <div className="flex items-center -space-x-4">
                                  {meld.map((c) => (
                                    <Card key={c.id} card={c} size="sm" disabled />
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {activeShowOpponents.map((opp) => {
                          const done = submittedIds.has(opp.id);
                          return (
                            <span
                              key={opp.id}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${
                                done
                                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                                  : "bg-slate-900 border-white/15 text-slate-300"
                              }`}
                            >
                              {done && <CheckCircle2 className="w-3 h-3" />}
                              <span>{opp.username}</span>
                              <span className="text-[9px] opacity-75">
                                {done ? "Submitted" : "Arranging..."}
                              </span>
                            </span>
                          );
                        })}
                      </div>

                      {canSubmitOpponentMelds ? (
                        <button
                          type="button"
                          onClick={() => onSubmitMelds(handGroups)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 font-black text-xs shadow-lg transition"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            Submit My Melds
                            {liveDeadwoodPreview !== null
                              ? ` (${liveDeadwoodPreview} pts)`
                              : ""}
                          </span>
                        </button>
                      ) : currentUserId === gameState.winnerId ? (
                        <span className="text-[11px] font-semibold text-emerald-300">
                          Waiting for opponents to submit...
                        </span>
                      ) : submittedIds.has(currentUserId) ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Melds submitted — waiting on table...
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : gameState?.status === "TOSS" ? (
                  <PriorityTossOverlay />
                ) : (
                  <DeckPiles
                    isShuffling={isShuffling}
                    shuffleLabel={shuffleLabel}
                    shuffleNonce={shuffleNonce}
                    activeDrag={activeDrag}
                    hoveredZone={hoveredZone}
                    shouldSuppressClick={shouldSuppressClick}
                    onDraw={onDrawWithSound}
                    onOpenDeclare={() => setShowDeclareModal(true, null)}
                    onStartDrag={handleStartDrag}
                    onEndDrag={handleEndDrag}
                    onHoverZone={handleHoverZone}
                    onDropOnZone={handleDropOnZone}
                    onTouchDragStart={handleTouchDragStart}
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT FLANK SLOT (2 / 3: renders automatically for 5P & 6P) */}
        {ringOpponents.right && (
          <div id="rightSlot">
            {renderOpponentTile(ringOpponents.right, "right")}
          </div>
        )}
      </main>

      {/* BAND 3: RESPONSIVE BOTTOM 3-COLUMN DOCK GRID (#bottom)
          Desktop (>= 1024px): [Local Video] | [Toolbar + Hand] | [Call Dock + Reactions]
          Tablet/Mobile (< 1024px): Hand spans full top row; Local Video (L) & Call Dock (R) underneath */}
      <section id="bottom">
        {/* Local Player ("You") LiveKit Video Tile */}
        <div id="bottom-self">
          {selfPlayer && (
            <VideoTile
              player={selfPlayer}
              isSelf={true}
              seatPlacement="self"
              bubblePlacement="top"
              videoTrack={selfMedia?.videoTrack}
              isMuted={selfMedia?.isMuted ?? (isMicMuted || micPermissionDenied)}
              isSpeaking={selfMedia?.isSpeaking ?? false}
              cameraLabel={selfMedia?.cameraLabel ?? "Camera Off"}
              turnProgress={selfPlayer.isCurrentTurn ? turnProgress : 1}
              turnSecondsRemaining={
                selfPlayer.isCurrentTurn ? displayedSeconds : undefined
              }
              turnResetKey={selfPlayer.isCurrentTurn ? turnResetKey : undefined}
              reactions={activeReactions.filter(
                (r) => r.playerId === selfPlayer.id
              )}
              pokerFace={
                pokerFaceEnabled && isLocalCameraLive
                  ? pokerFaces[selfPlayer.id] ?? null
                  : null
              }
              onVideoElementChange={handleLocalVideoElementChange}
            />
          )}
        </div>

        {/* Action Toolbar + Glassmorphic Hand Tray */}
        <div id="bottom-hand">
          <CardHand
            activeDrag={activeDrag}
            hoveredZone={hoveredZone}
            isDealingHand={isDealingHand}
            dealBatchKey={dealBatchKey}
            shouldSuppressClick={shouldSuppressClick}
            onDiscard={onDiscardWithSound}
            onDiscardCards={onDiscardCardsWithSound}
            onCallShow={onCallShow}
            onRequestJokerUnlock={onRequestJokerUnlock}
            onDeclare={() => {}}
            onDrop={onDrop}
            onSort={onSort}
            onStartDrag={handleStartDrag}
            onEndDrag={handleEndDrag}
            onHoverZone={handleHoverZone}
            onDropOnZone={handleDropOnZone}
            onTouchDragStart={handleTouchDragStart}
          />
        </div>

        {/* Floating Glass Call Dock (Mic, Camera, Chat + Quick Reactions 🔥😂👏😱) */}
        <div
          id="bottom-dock"
          className="glass-panel rounded-2xl mobile-landscape:rounded-xl p-1.5 sm:p-2 mobile-landscape:p-1 flex flex-row lg:flex-col items-center gap-1.5 mobile-landscape:gap-1"
        >
          {/* Media & Chat Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleMic}
              disabled={micPermissionDenied}
              title={
                micPermissionDenied
                  ? "Microphone permission denied"
                  : isMicMuted
                  ? "Unmute Microphone"
                  : "Mute Microphone"
              }
              className={`p-2 sm:p-2.5 mobile-landscape:p-1.5 rounded-xl mobile-landscape:rounded-lg border transition ${
                micPermissionDenied
                  ? "bg-slate-900/70 border-white/5 text-slate-600 cursor-not-allowed"
                  : isMicMuted
                  ? "bg-rose-600/90 hover:bg-rose-500 border-rose-400/60 text-white shadow-md shadow-rose-600/25"
                  : "bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-300 shadow-md shadow-emerald-500/15"
              }`}
            >
              {isMicMuted || micPermissionDenied ? (
                <MicOff className="w-4 h-4 mobile-landscape:w-3.5 mobile-landscape:h-3.5" />
              ) : (
                <Mic className="w-4 h-4 mobile-landscape:w-3.5 mobile-landscape:h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              disabled={cameraPermissionDenied}
              title={
                cameraPermissionDenied
                  ? "Camera unavailable (Audio Only)"
                  : isCameraOff
                  ? "Turn Camera On"
                  : "Turn Camera Off"
              }
              className={`p-2 sm:p-2.5 mobile-landscape:p-1.5 rounded-xl mobile-landscape:rounded-lg border transition ${
                cameraPermissionDenied
                  ? "bg-slate-900/70 border-white/5 text-slate-600 cursor-not-allowed"
                  : isCameraOff
                  ? "bg-rose-600/90 hover:bg-rose-500 border-rose-400/60 text-white shadow-md shadow-rose-600/25"
                  : "bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-300 shadow-md shadow-emerald-500/15"
              }`}
            >
              {isCameraOff || cameraPermissionDenied ? (
                <CameraOff className="w-4 h-4 mobile-landscape:w-3.5 mobile-landscape:h-3.5" />
              ) : (
                <Camera className="w-4 h-4 mobile-landscape:w-3.5 mobile-landscape:h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenChat}
              title="Open Table Chat"
              className="relative p-2 sm:p-2.5 mobile-landscape:p-1.5 rounded-xl mobile-landscape:rounded-lg bg-slate-800/85 hover:bg-slate-700 border border-white/10 text-amber-200 transition"
            >
              <MessageSquare className="w-4 h-4 mobile-landscape:w-3.5 mobile-landscape:h-3.5" />
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center leading-none shadow">
                  {unreadChatCount > 9 ? "9+" : unreadChatCount}
                </span>
              )}
            </button>
          </div>

          {/* Quick Emoji Reactions Row */}
          <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-950/60 rounded-xl px-1 py-0.5 border border-white/5">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSendReaction(emoji)}
                title={`React ${emoji}`}
                className="w-7 h-7 sm:w-8 sm:h-7 mobile-landscape:w-6 mobile-landscape:h-5 flex items-center justify-center rounded-lg hover:bg-white/10 active:scale-90 text-sm sm:text-base mobile-landscape:text-xs transition"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* OPPONENT SPOTLIGHT & MUTE MODAL */}
      {spotlightPlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSpotlightPlayerId(null)}
        >
          <div
            className="glass-panel w-full max-w-md rounded-3xl border border-amber-400/40 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold">
                  Seat #{spotlightPlayer.seatNumber}
                </span>
                <h3 className="text-base font-bold text-white">
                  {spotlightPlayer.username}
                </h3>
                {spotlightMedia?.videoTrack &&
                  pokerFaces[spotlightPlayer.id]?.vibe && (
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold leading-none ${
                        POKER_FACE_META[pokerFaces[spotlightPlayer.id].vibe]
                          .pillClass
                      }`}
                    >
                      {
                        POKER_FACE_META[pokerFaces[spotlightPlayer.id].vibe]
                          .displayText
                      }
                    </span>
                  )}
              </div>
              <button
                type="button"
                onClick={() => setSpotlightPlayerId(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="w-full aspect-video rounded-2xl overflow-hidden border border-white/15 bg-slate-950 shadow-inner">
                <SpotlightVideoFeed
                  player={spotlightPlayer}
                  videoTrack={spotlightMedia?.videoTrack}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-900/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    Cards
                  </div>
                  <div className="text-sm font-black text-amber-300 font-mono">
                    {spotlightPlayer.cardCount}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    Total Pts
                  </div>
                  <div className="text-sm font-black text-white font-mono">
                    {spotlightPlayer.score}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    Status
                  </div>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      spotlightPlayer.isEliminated ||
                      spotlightPlayer.connectionStatus !== "CONNECTED"
                        ? "text-rose-400"
                        : spotlightPlayer.hasDropped
                        ? "text-amber-300"
                        : "text-emerald-300"
                    }`}
                  >
                    {spotlightPlayer.isEliminated
                      ? "Eliminated"
                      : spotlightPlayer.hasDropped
                      ? "Dropped"
                      : spotlightPlayer.connectionStatus === "CONNECTED"
                      ? "Online"
                      : "Offline"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleMuteRemotePlayer(spotlightPlayer.id)}
                  className={`flex-1 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition ${
                    isSpotlightMutedLocally
                      ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30"
                      : "bg-rose-600/90 hover:bg-rose-500 border-rose-400/55 text-white"
                  }`}
                >
                  {isSpotlightMutedLocally ? (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>Unmute Player Audio</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4" />
                      <span>Mute Player Audio</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightPlayerId(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const Table: React.FC<TableProps> = ({
  roomCode,
  onDraw,
  onDiscard,
  onDiscardCards,
  onCallShow,
  onRequestJokerUnlock,
  onRespondJokerUnlock,
  onDeclare,
  onSubmitMelds,
  onSyncMelds,
  onNextRound,
  onRestartMatch,
  onReturnToLobby,
  onDrop,
  onSort,
  onSendChat,
  onSendReaction,
  onSendPokerFace,
  onExit,
}) => {
  const user = useAuthStore((s) => s.user);
  const {
    gameState,
    privateHand,
    handGroups,
    lobbyPlayers,
    showDeclareModal,
    setShowDeclareModal,
    error,
    pendingJokerVerifyRequest,
    jokerUnlockNotice,
    deckReshuffleNotice,
    setDeckReshuffleNotice,
    isMuted,
    toggleMuted,
    feltTheme,
    setFeltTheme,
    chatMessages,
    markChatRead,
  } = useGameStore();
  const {
    isCompactVideo,
    pokerFaceEnabled,
    videoStatus,
    videoStatusLabel,
    toggleCompactVideo,
    togglePokerFaceEnabled,
    requestRetry,
  } = useVideoStore();

  const [copiedCode, setCopiedCode] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showDropConfirm, setShowDropConfirm] = useState(false);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [showdownPolaroid, setShowdownPolaroid] =
    useState<ShowdownPolaroidResult | null>(null);
  const [polaroidShareFeedback, setPolaroidShareFeedback] = useState<
    string | null
  >(null);
  const [polaroidExpanded, setPolaroidExpanded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [turnFlashActive, setTurnFlashActive] = useState(false);
  const [moveFeedToast, setMoveFeedToast] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const {
    isMobileGameplay,
    isFullscreen,
    triggerFullscreenAndLandscape,
  } = useMobileFullscreenLandscape({ autoTriggerOnFirstGesture: true });

  // Riffle Shuffle & Staggered 13-Card Deal-In Animation State
  const [isShuffling, setIsShuffling] = useState(false);
  const [shuffleLabel, setShuffleLabel] = useState("Shuffling & dealing...");
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [isDealingHand, setIsDealingHand] = useState(false);
  const [dealBatchKey, setDealBatchKey] = useState(0);

  const prevTurnPlayerRef = useRef<string | null>(null);
  const lastWarningSecondRef = useRef<number | null>(null);
  const lastMoveTimestampRef = useRef<number | null>(null);
  const originalTitleRef = useRef<string | null>(null);
  const celebratedKeyRef = useRef<string | null>(null);
  const capturedPolaroidKeyRef = useRef<string | null>(null);
  const polaroidFeedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevStatusRef = useRef<GameStatus | null>(null);
  const prevRoundRef = useRef<number | null>(null);
  const prevClosedDeckCountRef = useRef<number | null>(null);
  const pendingDealAnimationRef = useRef<boolean>(false);
  const shuffleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dealTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnFlashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moveFeedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Unlock Web Audio API on first user gesture
  useEffect(() => {
    soundEffects.installUnlock();
  }, []);

  const triggerRiffleShuffle = useCallback(
    (label: string, withHandDeal: boolean) => {
      setShuffleLabel(label);
      setShuffleNonce((n) => n + 1);
      setIsShuffling(true);
      soundEffects.playCardShuffle(isMuted);

      if (shuffleTimeoutRef.current) {
        clearTimeout(shuffleTimeoutRef.current);
      }
      shuffleTimeoutRef.current = setTimeout(() => {
        setIsShuffling(false);
      }, 1080);

      if (withHandDeal) {
        pendingDealAnimationRef.current = true;
      }
    },
    [isMuted]
  );

  // Detect: (1) TOSS -> PLAYING, (2) NEXT_ROUND / new round start, (3) discard-pile reshuffle
  useEffect(() => {
    if (!gameState) return;
    const prevStatus = prevStatusRef.current;
    const prevRound = prevRoundRef.current;
    const prevClosed = prevClosedDeckCountRef.current;

    const currStatus = gameState.status;
    const currRound = gameState.roundNumber ?? 1;
    const currClosed = gameState.closedDeckCount;

    const isTossFinished =
      prevStatus === "TOSS" &&
      (currStatus === "PLAYING" || currStatus === "DEALING");
    const isNewRoundStarted =
      (currStatus === "PLAYING" || currStatus === "DEALING") &&
      ((prevRound !== null && currRound > prevRound) ||
        (prevStatus === null && currStatus === "PLAYING") ||
        (prevStatus === "ROUND_END" && currStatus === "PLAYING"));
    const isDiscardReshuffled =
      prevStatus === "PLAYING" &&
      currStatus === "PLAYING" &&
      prevRound === currRound &&
      prevClosed !== null &&
      currClosed > prevClosed;

    if (isTossFinished) {
      triggerRiffleShuffle("Shuffling & dealing...", true);
    } else if (isNewRoundStarted) {
      triggerRiffleShuffle(
        currRound > 1
          ? `Shuffling Round ${currRound}...`
          : "Shuffling & dealing...",
        true
      );
    } else if (isDiscardReshuffled) {
      triggerRiffleShuffle("Closed deck reshuffled from open pile", false);
    }

    prevStatusRef.current = currStatus;
    prevRoundRef.current = currRound;
    prevClosedDeckCountRef.current = currClosed;
  }, [
    gameState?.status,
    gameState?.roundNumber,
    gameState?.closedDeckCount,
    triggerRiffleShuffle,
  ]);

  // Trigger staggered 13-card deal-in animation as soon as the fresh round hand arrives
  useEffect(() => {
    if (
      !pendingDealAnimationRef.current ||
      gameState?.status !== "PLAYING" ||
      privateHand.length < 13
    ) {
      return;
    }

    pendingDealAnimationRef.current = false;
    setDealBatchKey((k) => k + 1);
    setIsDealingHand(true);

    if (dealTimeoutRef.current) {
      clearTimeout(dealTimeoutRef.current);
    }
    dealTimeoutRef.current = setTimeout(() => {
      setIsDealingHand(false);
    }, 1150);
  }, [gameState?.status, privateHand.length, shuffleNonce]);

  // Sync body.compact class for Compact Video scaling (0.86)
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("compact", isCompactVideo);
    return () => {
      document.body.classList.remove("compact");
    };
  }, [isCompactVideo]);

  useEffect(() => {
    return () => {
      if (shuffleTimeoutRef.current) clearTimeout(shuffleTimeoutRef.current);
      if (dealTimeoutRef.current) clearTimeout(dealTimeoutRef.current);
      if (turnFlashTimeoutRef.current) clearTimeout(turnFlashTimeoutRef.current);
      if (moveFeedTimeoutRef.current) clearTimeout(moveFeedTimeoutRef.current);
      if (typeof document !== "undefined" && originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
      }
    };
  }, []);

  const handleDrawWithSound = useCallback(
    (source: "CLOSED" | "DISCARD") => {
      soundEffects.playCardDraw(isMuted);
      onDraw(source);
    },
    [isMuted, onDraw]
  );

  const handleDiscardWithSound = useCallback(
    (cardId: string) => {
      soundEffects.playCardDiscard(isMuted);
      onDiscard(cardId);
    },
    [isMuted, onDiscard]
  );

  const activeDeadline =
    gameState?.status === "SHOW"
      ? gameState.showEndsAt ?? gameState.turnEndsAt ?? null
      : gameState?.status === "PLAYING"
      ? gameState.turnEndsAt ?? null
      : gameState?.status === "TOSS"
      ? gameState.tossEndsAt ?? null
      : gameState?.status === "ROUND_END"
      ? gameState.nextRoundEndsAt ?? null
      : null;

  const activeTotalDurationMs =
    gameState?.status === "SHOW"
      ? (gameState.showTimeLimitSeconds ?? 30) * 1000
      : gameState?.status === "TOSS"
      ? 3500
      : (gameState?.turnTimeLimitSeconds ?? 30) * 1000;

  // Smooth 250ms ticker so SVG turn-timer & Pure Life 10s verification bar animate fluidly
  useEffect(() => {
    if (!activeDeadline && !pendingJokerVerifyRequest) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => clearInterval(interval);
  }, [activeDeadline, pendingJokerVerifyRequest]);

  const remainingMs = activeDeadline ? Math.max(0, activeDeadline - nowMs) : 0;
  const displayedSeconds = activeDeadline
    ? Math.max(0, Math.ceil(remainingMs / 1000))
    : Math.max(0, gameState?.turnTimeRemainingSeconds ?? 0);
  const turnProgress =
    activeDeadline && activeTotalDurationMs > 0
      ? Math.max(0, Math.min(1, remainingMs / activeTotalDurationMs))
      : 1;

  // Auto-scroll chat drawer & clear unread count when opened
  useEffect(() => {
    if (showChatDrawer) {
      markChatRead();
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [showChatDrawer, chatMessages.length, markChatRead]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatDraft("");
  };

  const copyCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const isShowPhase = gameState?.status === "SHOW";
  const isRoundEnd = gameState?.status === "ROUND_END";
  const isGameOver = gameState?.status === "GAME_OVER";

  const currentUserId = user?.id ?? "";
  const isHost = Boolean(
    lobbyPlayers.find((p) => p.userId === currentUserId)?.isHost
  );
  const currentPlayerInfo = gameState?.players.find(
    (p) => p.id === currentUserId
  );
  const winnerPlayer = gameState?.players.find(
    (p) => p.id === gameState.winnerId
  );
  const submittedIds = useMemo(
    () => new Set(gameState?.submittedMeldPlayerIds ?? []),
    [gameState?.submittedMeldPlayerIds]
  );

  const canSubmitOpponentMelds = Boolean(
    isShowPhase &&
      currentPlayerInfo &&
      !currentPlayerInfo.hasDropped &&
      currentUserId !== gameState?.winnerId &&
      !submittedIds.has(currentUserId)
  );

  const liveDeadwoodPreview = useMemo(() => {
    if (!canSubmitOpponentMelds || handGroups.length === 0) return null;
    return ClientEvaluator.calculatePlayerScore(handGroups).points;
  }, [canSubmitOpponentMelds, handGroups]);

  // Closed Deck reshuffled toast auto-dismiss
  useEffect(() => {
    if (!deckReshuffleNotice) return;
    const t = window.setTimeout(() => setDeckReshuffleNotice(null), 4200);
    return () => window.clearTimeout(t);
  }, [deckReshuffleNotice, setDeckReshuffleNotice]);

  // STRICT DECLARE-WINDOW SYNC: whenever the opponent SHOW window is open, send the
  // player's current local group arrangement to the server (on window open and on every
  // re-arrangement) so that if the Show timer expires / the player disconnects before
  // submitting, the server scores their ACTUAL synced deadwood — never a flat 80.
  const isShowOpponentForSync = Boolean(
    isShowPhase && currentPlayerInfo && currentUserId !== gameState?.winnerId
  );
  useEffect(() => {
    if (!onSyncMelds || !isShowOpponentForSync) return;
    if (handGroups.length === 0) return;
    onSyncMelds(handGroups);
  }, [onSyncMelds, isShowOpponentForSync, handGroups]);

  const deckCountLabel = formatDeckCountLabel(
    gameState?.deckCount ??
      (gameState?.players?.length
        ? getDeckCountForPlayerCount(gameState.players.length)
        : 2)
  );

  const roundNumber = gameState?.roundNumber ?? 1;
  const targetPoints = gameState?.targetPoints ?? 101;
  const isPool201 = targetPoints >= 201;
  const firstDropPenalty = isPool201 ? 24 : 20;
  const middleDropPenalty = isPool201 ? 48 : 40;
  const isPlayerFirstDrop = currentPlayerInfo ? !currentPlayerInfo.hasDrawn : true;
  const activeDropPenalty = isPlayerFirstDrop
    ? firstDropPenalty
    : middleDropPenalty;
  const activeSurvivorsCount = useMemo(() => {
    if (!gameState) return 0;
    return gameState.players.filter(
      (p) => !p.isEliminated && p.score < targetPoints
    ).length;
  }, [gameState, targetPoints]);
  const hasMoreRounds = isRoundEnd && activeSurvivorsCount >= 2;
  const nextRoundSeconds =
    isRoundEnd && gameState?.nextRoundEndsAt
      ? Math.max(0, Math.ceil((gameState.nextRoundEndsAt - nowMs) / 1000))
      : null;

  const finalRankings = useMemo(() => {
    if (!gameState) return [];
    if (gameState.rankings && gameState.rankings.length > 0) {
      return gameState.rankings;
    }
    return [...gameState.players]
      .sort((a, b) => a.score - b.score)
      .map((p, idx) => ({
        playerId: p.id,
        username: p.username,
        totalScore: p.score,
        rank: idx + 1,
      }));
  }, [gameState]);

  const activeShowOpponents = useMemo(() => {
    if (!gameState) return [];
    return gameState.players.filter(
      (p) => p.id !== gameState.winnerId && !p.hasDropped
    );
  }, [gameState]);

  const isLocalTurn = Boolean(
    gameState?.status === "PLAYING" &&
      currentUserId &&
      gameState.currentTurnPlayerId === currentUserId
  );

  // Part 2 Item 6: Non-intrusive Live Move Feed Toast on every table action
  useEffect(() => {
    const action = gameState?.lastAction;
    if (!action || !action.timestamp) return;
    if (lastMoveTimestampRef.current === action.timestamp) return;
    lastMoveTimestampRef.current = action.timestamp;

    setMoveFeedToast({
      id: action.timestamp,
      text: formatMoveFeedMessage(action),
    });

    if (moveFeedTimeoutRef.current) {
      clearTimeout(moveFeedTimeoutRef.current);
    }
    moveFeedTimeoutRef.current = setTimeout(() => {
      setMoveFeedToast(null);
    }, 3600);
  }, [gameState?.lastAction]);

  // Part 2 Item 7: Turn-Start Device Alerts (two-tone chime + vibrate + 0.8s gold flash + document.title)
  useEffect(() => {
    if (typeof document !== "undefined" && originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }

    if (!gameState || gameState.status !== "PLAYING") {
      prevTurnPlayerRef.current = null;
      lastWarningSecondRef.current = null;
      if (typeof document !== "undefined" && originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
      }
      return;
    }

    const turnId = gameState.currentTurnPlayerId ?? null;
    if (
      turnId &&
      turnId !== prevTurnPlayerRef.current &&
      turnId === currentUserId
    ) {
      soundEffects.playTurnAlert(isMuted);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate([100, 50, 100]);
        } catch {}
      }
      setTurnFlashActive(true);
      if (turnFlashTimeoutRef.current) {
        clearTimeout(turnFlashTimeoutRef.current);
      }
      turnFlashTimeoutRef.current = setTimeout(() => {
        setTurnFlashActive(false);
      }, 820);
      lastWarningSecondRef.current = null;
    }

    if (typeof document !== "undefined") {
      if (turnId === currentUserId) {
        document.title = "🔔 YOUR TURN! — RummyGo";
      } else if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
      }
    }

    prevTurnPlayerRef.current = turnId;
  }, [gameState, currentUserId, isMuted]);

  // Part 2 Item 7: Low-timer warning tick at <= 5s + short vibrate at 5s
  useEffect(() => {
    if (!isLocalTurn || displayedSeconds > 5 || displayedSeconds <= 0) {
      if (displayedSeconds > 5) {
        lastWarningSecondRef.current = null;
      }
      return;
    }
    if (lastWarningSecondRef.current === displayedSeconds) return;
    lastWarningSecondRef.current = displayedSeconds;

    soundEffects.playTurnWarningTick(isMuted);
    if (
      displayedSeconds === 5 &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      try {
        navigator.vibrate(60);
      } catch {}
    }
  }, [isLocalTurn, displayedSeconds, isMuted]);

  // Confetti + win fanfare celebration on ROUND_END / GAME_OVER
  useEffect(() => {
    if (
      !gameState ||
      (gameState.status !== "ROUND_END" && gameState.status !== "GAME_OVER")
    ) {
      return;
    }

    const celebrationKey = `${gameState.status}-${gameState.roundNumber ?? 1}-${gameState.winnerId ?? ""}`;
    if (celebratedKeyRef.current === celebrationKey) return;

    const championId = finalRankings[0]?.playerId;
    const localWonRound = Boolean(
      currentUserId && gameState.winnerId === currentUserId
    );
    const localWonGame = Boolean(
      gameState.status === "GAME_OVER" &&
        currentUserId &&
        championId === currentUserId
    );

    if (localWonRound || localWonGame) {
      celebratedKeyRef.current = celebrationKey;
      soundEffects.playWinFanfare(isMuted);
      confetti({
        particleCount: gameState.status === "GAME_OVER" ? 130 : 80,
        spread: 75,
        origin: { y: 0.6 },
        colors: ["#f6e09e", "#d4af37", "#34d399", "#ffffff"],
      });
    }
  }, [gameState, currentUserId, finalRankings, isMuted]);

  // Instant 100% client-side Showdown Polaroid frame capture on ROUND_END / GAME_OVER
  useEffect(() => {
    if (!gameState) return;

    if (gameState.status !== "ROUND_END" && gameState.status !== "GAME_OVER") {
      if (
        gameState.status === "PLAYING" ||
        gameState.status === "TOSS" ||
        gameState.status === "WAITING"
      ) {
        capturedPolaroidKeyRef.current = null;
        setShowdownPolaroid(null);
        setPolaroidExpanded(false);
        setPolaroidShareFeedback(null);
      }
      return;
    }

    const captureKey = `${gameState.gameId}:${gameState.roundNumber ?? 1}:${gameState.status}`;
    if (capturedPolaroidKeyRef.current === captureKey) return;
    capturedPolaroidKeyRef.current = captureKey;

    try {
      const pokerFacesSnapshot = { ...useGameStore.getState().pokerFaces };
      const polaroid = captureShowdownPolaroid({
        gameState,
        currentUserId,
        pokerFaces: pokerFacesSnapshot,
      });
      setShowdownPolaroid(polaroid);
      setPolaroidShareFeedback(null);
    } catch {
      // Never block or delay Round Summary modal if canvas capture fails
      setShowdownPolaroid(null);
    }
  }, [gameState, currentUserId]);

  useEffect(() => {
    return () => {
      if (polaroidFeedbackTimeoutRef.current) {
        clearTimeout(polaroidFeedbackTimeoutRef.current);
      }
    };
  }, []);

  const handleSharePolaroid = useCallback(async () => {
    if (!showdownPolaroid) return;
    const outcome = await shareShowdownPolaroid(showdownPolaroid);
    if (outcome === "cancelled") return;
    const msg =
      outcome === "shared"
        ? "Shared!"
        : outcome === "copied"
        ? "Copied PNG!"
        : "Saved PNG!";
    setPolaroidShareFeedback(msg);
    if (polaroidFeedbackTimeoutRef.current) {
      clearTimeout(polaroidFeedbackTimeoutRef.current);
    }
    polaroidFeedbackTimeoutRef.current = setTimeout(() => {
      setPolaroidShareFeedback(null);
    }, 2600);
  }, [showdownPolaroid]);

  const isVideoLive = videoStatus === "live" || videoStatus === "audio-only";
  const activePlayerCount = Math.min(
    6,
    Math.max(2, gameState?.players.length ?? 2)
  );

  const handleDiscardCardsWithSound = useCallback(
    (cardIds: string[]) => {
      soundEffects.playCardDiscard(isMuted);
      if (onDiscardCards) {
        onDiscardCards(cardIds);
      } else if (cardIds.length === 1) {
        onDiscard(cardIds[0]);
      }
    },
    [isMuted, onDiscard, onDiscardCards]
  );

  const activeModeSubtitle = formatTableModeSubtitle(
    gameState?.gameMode,
    targetPoints
  );
  const isLeastCountMode = gameState?.gameMode === "LEAST_COUNT";
  const jokerVerifySecondsLeft = pendingJokerVerifyRequest
    ? Math.max(
        0,
        Math.ceil((pendingJokerVerifyRequest.expiresAt - nowMs) / 1000)
      )
    : 0;
  const jokerVerifyProgressPct = pendingJokerVerifyRequest
    ? Math.max(
        0,
        Math.min(
          100,
          ((pendingJokerVerifyRequest.expiresAt - nowMs) / 10000) * 100
        )
      )
    : 0;

  const stageElement = (
    <TableStage
      turnProgress={turnProgress}
      displayedSeconds={displayedSeconds}
      isShowPhase={isShowPhase}
      isShuffling={isShuffling}
      shuffleLabel={shuffleLabel}
      shuffleNonce={shuffleNonce}
      isDealingHand={isDealingHand}
      dealBatchKey={dealBatchKey}
      canSubmitOpponentMelds={canSubmitOpponentMelds}
      liveDeadwoodPreview={liveDeadwoodPreview}
      winnerPlayer={winnerPlayer}
      activeShowOpponents={activeShowOpponents}
      submittedIds={submittedIds}
      onDrawWithSound={handleDrawWithSound}
      onDiscardWithSound={handleDiscardWithSound}
      onDiscardCardsWithSound={handleDiscardCardsWithSound}
      onCallShow={onCallShow}
      onRequestJokerUnlock={onRequestJokerUnlock}
      onSubmitMelds={onSubmitMelds}
      onDrop={() => setShowDropConfirm(true)}
      onSort={onSort}
      onSendReaction={onSendReaction}
      onSendPokerFace={onSendPokerFace}
      onOpenChat={() => setShowChatDrawer(true)}
    />
  );

  return (
    <div
      data-felt-theme={feltTheme}
      data-players={activePlayerCount}
      data-compact-video={isCompactVideo ? "true" : "false"}
      className="relative h-[100dvh] w-full overflow-hidden flex flex-col justify-between royal-backdrop text-white select-none"
    >
      {/* Shared SVG Gold Gradient for Animated Turn-Timer Borders */}
      <svg
        width="0"
        height="0"
        className="absolute pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="goldTimerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f6e09e" />
            <stop offset="50%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
      </svg>

      {/* Mobile Portrait Lock Overlay (keeps Table, Socket.IO & LiveKit mounted) */}
      <RotateDeviceOverlay />

      {/* Declare Confirmation Modal */}
      {showDeclareModal && (
        <DeclareModal
          onConfirmDeclare={onDeclare}
          onClose={() => setShowDeclareModal(false)}
        />
      )}

      {/* Turn-Start 0.8s Golden Inner-Edge Viewport Flash */}
      {turnFlashActive && (
        <div
          aria-hidden="true"
          className="turn-edge-flash pointer-events-none fixed inset-0 z-40"
        />
      )}

      {/* Non-Intrusive Live Move Feed Toast Pill */}
      {moveFeedToast && !error && (
        <div
          key={moveFeedToast.id}
          className={`pointer-events-none fixed ${
            isMobileGameplay
              ? "top-2"
              : "top-12 sm:top-14 mobile-landscape:top-2"
          } left-1/2 -translate-x-1/2 z-40 glass-pill px-3.5 py-1 rounded-full border border-[#f6e09e]/45 text-[10px] sm:text-xs font-semibold text-amber-100 shadow-xl whitespace-nowrap`}
        >
          {moveFeedToast.text}
        </div>
      )}

      {/* Eliminated / Mid-Round Reconnected Spectator Banner */}
      {gameState?.status === "PLAYING" &&
        currentPlayerInfo &&
        (currentPlayerInfo.isEliminated ||
          currentPlayerInfo.hasDropped ||
          currentPlayerInfo.canPlayCurrentRound === false) && (
          <div
            className={`pointer-events-none fixed ${
              isMobileGameplay
                ? "top-9"
                : "top-[74px] sm:top-[82px] mobile-landscape:top-9"
            } left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full bg-slate-950/90 border border-rose-400/50 text-rose-200 text-[10px] sm:text-xs font-bold shadow-lg whitespace-nowrap`}
          >
            {currentPlayerInfo.isEliminated
              ? `Eliminated (${currentPlayerInfo.score}/${targetPoints} pts) — Spectating live table`
              : "Sitting out this round — you will automatically rejoin next round"}
          </div>
        )}

      {/* Error Toast */}
      {error && (
        <div
          className={`fixed ${
            isMobileGameplay
              ? "top-2"
              : "top-14 mobile-landscape:top-2"
          } left-1/2 -translate-x-1/2 z-50 bg-red-600/95 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-2xl border border-red-400 animate-bounce`}
        >
          {error}
        </div>
      )}

      {/* Closed Joker Unlock Result Toast */}
      {jokerUnlockNotice && !error && (
        <div
          key={jokerUnlockNotice.id}
          className={`fixed ${
            isMobileGameplay
              ? "top-2"
              : "top-14 mobile-landscape:top-2"
          } left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-extrabold shadow-2xl border flex items-center gap-2 ${
            jokerUnlockNotice.unlocked
              ? "bg-emerald-600/95 border-emerald-300 text-white"
              : "bg-red-600/95 border-red-300 text-white"
          }`}
        >
          {jokerUnlockNotice.unlocked ? (
            <ShieldCheck className="w-4 h-4 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{jokerUnlockNotice.message}</span>
        </div>
      )}

      {/* Closed Deck Reshuffled from Open Pile Toast */}
      {deckReshuffleNotice && (
        <div
          key={deckReshuffleNotice.id}
          className={`fixed ${
            isMobileGameplay ? "top-2" : "top-14 mobile-landscape:top-2"
          } left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-extrabold shadow-2xl border flex items-center gap-2 bg-sky-700/95 border-sky-300 text-white`}
        >
          <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
          <span>{deckReshuffleNotice.message}</span>
        </div>
      )}

      {/* CLOSED JOKER: PURE LIFE VERIFICATION POPUP FOR NEXT ACTIVE PLAYER */}
      {pendingJokerVerifyRequest && (
        <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-md rounded-3xl border border-amber-400/60 overflow-hidden shadow-2xl">
            {/* Live 10s Countdown Bar */}
            <div className="h-1.5 w-full bg-slate-900">
              <div
                className="h-full bg-gradient-to-r from-[#f6e09e] via-[#d4af37] to-emerald-400 transition-[width] duration-200 ease-linear"
                style={{ width: `${jokerVerifyProgressPct}%` }}
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      Verify Pure Sequence
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      <strong className="text-amber-300">
                        {pendingJokerVerifyRequest.requesterUsername}
                      </strong>{" "}
                      wants to unlock the Closed Joker
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 font-mono text-xs font-black shrink-0">
                  {jokerVerifySecondsLeft}s
                </span>
              </div>

              {/* Submitted Cards Preview */}
              <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-3 flex flex-wrap items-center justify-center gap-2">
                {pendingJokerVerifyRequest.cards.map((c) => (
                  <Card key={c.id} card={c} size="sm" disabled />
                ))}
              </div>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                Confirm if these cards form a valid{" "}
                <strong className="text-emerald-300">Pure Sequence</strong>{" "}
                (3+ consecutive same-suit cards, no printed jokers). Server rules
                enforce final accuracy on Reject or timeout.
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onRespondJokerUnlock?.(
                      pendingJokerVerifyRequest.requestId,
                      "REJECT"
                    )
                  }
                  className="flex-1 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-lg shadow-rose-600/25"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onRespondJokerUnlock?.(
                      pendingJokerVerifyRequest.requestId,
                      "ACCEPT"
                    )
                  }
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 hover:brightness-110 text-slate-950 text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Accept</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BAND 1: SINGLE-ROW RUMMYGO GLASSMORPHIC TOP HUD BAR (Hidden on mobile viewports max-height: 520px landscape or mobile UA) */}
      <header
        className={`${
          isMobileGameplay ? "hidden" : "flex mobile-landscape:hidden"
        } shrink-0 h-11 sm:h-12 w-full items-center justify-between gap-2 px-2.5 sm:px-4 glass-panel border-x-0 border-t-0 border-b border-white/10 z-30`}
      >
        {/* Left: RummyGo Gold Star Emblem + Room Code + Live Video Pill */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 mobile-landscape:w-6 mobile-landscape:h-6 rounded-xl bg-gradient-to-br from-[#f6e09e] via-[#d4af37] to-[#8c6b1c] flex items-center justify-center shadow-md shadow-amber-500/20">
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-950" />
            </div>
            <div className="hidden sm:flex flex-col leading-none">
              <span className="font-serif-luxury text-sm font-bold tracking-wide text-[#f6e09e]">
                RummyGo
              </span>
              <span className="text-[9px] uppercase tracking-[0.14em] text-slate-300">
                {activeModeSubtitle} • {deckCountLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 glass-pill px-2 py-1 mobile-landscape:py-0.5 rounded-lg shrink-0">
            <span className="hidden md:inline text-[10px] text-slate-400">
              Table
            </span>
            <span className="text-[11px] sm:text-xs font-mono font-bold text-[#f6e09e] leading-none">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={copyCode}
              className="text-slate-400 hover:text-white p-0.5 transition"
              title="Copy Room Code"
            >
              {copiedCode ? (
                <span className="text-[9px] text-emerald-400 font-bold">✓</span>
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>
          </div>

          {/* LIVE VIDEO Pulsing Pill */}
          <div
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 mobile-landscape:py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
              videoStatus === "live"
                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                : videoStatus === "audio-only"
                ? "bg-amber-500/15 border-amber-400/40 text-amber-200"
                : videoStatus === "connecting"
                ? "bg-sky-500/15 border-sky-400/40 text-sky-200"
                : "bg-slate-900/90 border-white/15 text-slate-400"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                videoStatus === "live"
                  ? "bg-emerald-400 animate-ping"
                  : videoStatus === "audio-only"
                  ? "bg-amber-400"
                  : videoStatus === "connecting"
                  ? "bg-sky-400 animate-pulse"
                  : "bg-slate-500"
              }`}
            />
            <span>{videoStatusLabel}</span>
            {!isVideoLive && videoStatus === "offline" && (
              <button
                type="button"
                onClick={requestRetry}
                className="ml-0.5 text-amber-300 hover:text-white transition"
                title="Reconnect Video"
              >
                <RefreshCw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {/* Turn / Show Countdown Pill */}
          {gameState &&
            (gameState.status === "PLAYING" || gameState.status === "SHOW") && (
              <div
                className={`flex items-center gap-1 px-2 py-1 mobile-landscape:py-0.5 rounded-lg border text-[11px] font-mono font-bold shrink-0 ${
                  displayedSeconds <= 5
                    ? "bg-red-600/25 border-red-400/60 text-red-200 animate-pulse"
                    : "bg-slate-900/80 border-amber-400/30 text-[#f6e09e]"
                }`}
              >
                <Clock className="w-3 h-3 shrink-0" />
                <span>{displayedSeconds}s</span>
              </div>
            )}
        </div>

        {/* Right: Scoreboard, Compact Video Toggle, Settings, Leave */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowScoreboard(true)}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 mobile-landscape:py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-amber-200 transition"
            title="Scoreboard"
          >
            <Trophy className="w-3.5 h-3.5 text-[#f6e09e]" />
            <span className="hidden md:inline mobile-landscape:hidden">
              Scoreboard
            </span>
          </button>

          <button
            type="button"
            onClick={toggleCompactVideo}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 mobile-landscape:py-1 rounded-lg border text-[11px] font-semibold transition ${
              isCompactVideo
                ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                : "bg-slate-800/80 hover:bg-slate-700 border-white/10 text-slate-200"
            }`}
            title={
              isCompactVideo
                ? "Switch to Standard Video Tiles"
                : "Switch to Compact Video Tiles"
            }
          >
            {isCompactVideo ? (
              <Maximize2 className="w-3.5 h-3.5" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline mobile-landscape:hidden">
              {isCompactVideo ? "Compact Video" : "Standard Video"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="p-1.5 mobile-landscape:p-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-amber-200 transition"
            title="RummyGo Rules & Drop Penalties"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="p-1.5 mobile-landscape:p-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-200 transition"
            title="Table Settings & Felt Theme"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 mobile-landscape:py-1 rounded-lg bg-red-950/60 hover:bg-red-900/80 border border-red-500/35 text-red-200 text-[11px] font-bold transition"
            title="Leave Table"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline mobile-landscape:hidden">
              Leave
            </span>
          </button>
        </div>
      </header>

      {/* HEADERLESS MOBILE GAMEPLAY: TINY FLOATING CORNER MENU PILL + LIGHTWEIGHT OVERLAY */}
      <div
        className={`${
          isMobileGameplay ? "flex" : "hidden mobile-landscape:flex"
        } fixed top-2 right-2 z-40 items-center gap-1.5`}
      >
        {gameState &&
          (gameState.status === "PLAYING" || gameState.status === "SHOW") && (
            <div
              className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-mono font-bold shadow-lg backdrop-blur-md ${
                displayedSeconds <= 5
                  ? "bg-red-600/85 border-red-300/70 text-white animate-pulse"
                  : "bg-slate-950/80 border-amber-400/40 text-[#f6e09e]"
              }`}
            >
              <Clock className="w-2.5 h-2.5 shrink-0" />
              <span>{displayedSeconds}s</span>
            </div>
          )}

        <button
          type="button"
          onClick={() => setShowMobileMenu((v) => !v)}
          aria-label="Open table menu"
          title="Table Menu (Scoreboard, Rules, Settings, Leave)"
          className="glass-panel flex items-center gap-1 px-2 py-1.5 rounded-full border border-amber-400/45 text-[#f6e09e] hover:bg-slate-800/90 active:scale-95 transition shadow-xl"
        >
          <Settings className="w-3.5 h-3.5" />
          <MoreVertical className="w-3.5 h-3.5 -ml-0.5" />
        </button>
      </div>

      {showMobileMenu && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-start justify-end p-2.5"
          onClick={() => setShowMobileMenu(false)}
        >
          <div
            className="glass-panel w-56 rounded-2xl border border-amber-400/45 shadow-2xl overflow-hidden mt-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Compact Table Info Row */}
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-950/60">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold truncate">
                  {activeModeSubtitle}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-xs font-mono font-black text-[#f6e09e]">
                    #{roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={copyCode}
                    className="text-slate-400 hover:text-white transition"
                    title="Copy Room Code"
                  >
                    {copiedCode ? (
                      <span className="text-[10px] text-emerald-400 font-bold">
                        ✓
                      </span>
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMenu(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
                aria-label="Close table menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Lightweight Quick Actions */}
            <div className="p-1.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowScoreboard(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left text-xs font-bold text-amber-200 transition"
              >
                <Trophy className="w-3.5 h-3.5 text-[#f6e09e] shrink-0" />
                <span>Scoreboard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowRulesModal(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left text-xs font-bold text-slate-100 transition"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Rules</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowSettings(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left text-xs font-bold text-slate-100 transition"
              >
                <Settings className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>Settings</span>
              </button>

              {!isFullscreen && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMobileMenu(false);
                    void triggerFullscreenAndLandscape();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 text-left text-xs font-bold text-emerald-300 transition"
                >
                  <RotateCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Rotate &amp; Fullscreen</span>
                </button>
              )}

              <div className="h-px bg-white/10 my-1" />

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  onExit();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/80 text-left text-xs font-bold text-red-200 transition"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Leave Table</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BAND 2 + BAND 3 (LiveKit VideoOverlay is mounted persistently in room/[code]/page.tsx) */}
      <VideoErrorBoundary fallback={stageElement}>
        {stageElement}
      </VideoErrorBoundary>

      {/* COLLAPSIBLE TABLE CHAT (<= 640px: 55dvh Rounded Bottom Sheet; > 640px: Side Drawer) */}
      {showChatDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end justify-center sm:items-stretch sm:justify-end"
          onClick={() => setShowChatDrawer(false)}
        >
          <aside
            className="chat-sheet-enter w-full h-[55dvh] rounded-t-3xl border-t border-white/15 sm:w-full sm:max-w-sm sm:h-full sm:rounded-none sm:border-t-0 sm:border-l glass-panel flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Bottom-Sheet Grab Handle */}
            <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
              <span className="w-10 h-1 rounded-full bg-white/25" />
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 sm:py-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#f6e09e]" />
                <h3 className="text-sm font-bold text-white">Table Chat</h3>
                <span className="text-[10px] font-mono text-slate-400">
                  #{roomCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowChatDrawer(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 text-xs px-6 gap-1.5">
                  <MessageSquare className="w-7 h-7 text-slate-600" />
                  <p>No messages yet. Say hello to the table!</p>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isMine = msg.playerId === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <span className="text-[10px] text-slate-400 mb-0.5 px-1">
                        {isMine ? "You" : msg.username}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs break-words ${
                          isMine
                            ? "bg-gradient-to-r from-[#d4af37]/30 to-[#f6e09e]/20 border border-[#f6e09e]/40 text-amber-50 rounded-br-sm"
                            : "bg-slate-800/90 border border-white/10 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleChatSubmit}
              className="p-3 border-t border-white/10 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                maxLength={300}
                placeholder="Type a message..."
                className="flex-1 bg-slate-950/90 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#f6e09e]"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                className="p-2 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] disabled:opacity-40 text-slate-950 font-bold transition"
                title="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        </div>
      )}

      {/* SCOREBOARD MODAL (Round-by-Round + Cumulative Scores) */}
      {showScoreboard && gameState && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowScoreboard(false)}
        >
          <div
            className="glass-panel w-full max-w-lg max-h-[85dvh] rounded-3xl border border-amber-400/40 overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#f6e09e]" />
                <div>
                  <h3 className="text-base font-bold text-white leading-tight">
                    Table Scoreboard
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Pool {targetPoints} • Round {roundNumber} • Lowest points leads
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScoreboard(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="space-y-2">
                {finalRankings.map((r, idx) => (
                  <div
                    key={r.playerId}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                      idx === 0
                        ? "bg-amber-500/15 border-amber-400/45"
                        : "bg-slate-900/70 border-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                          idx === 0
                            ? "bg-gradient-to-r from-[#f6e09e] to-[#d4af37] text-slate-950"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        #{r.rank}
                      </span>
                      <span className="text-sm font-bold text-white">
                        {r.username}
                        {r.playerId === currentUserId ? " (You)" : ""}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-black text-[#f6e09e]">
                      {r.totalScore} pts
                    </span>
                  </div>
                ))}
              </div>

              {gameState.roundHistory && gameState.roundHistory.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Round-by-Round Breakdown
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-1.5 pr-3">Player</th>
                          {gameState.roundHistory.map((rh) => (
                            <th
                              key={rh.roundNumber}
                              className="py-1.5 px-2 text-right font-mono"
                            >
                              R{rh.roundNumber}
                            </th>
                          ))}
                          <th className="py-1.5 pl-2 text-right font-mono text-[#f6e09e]">
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {finalRankings.map((r) => (
                          <tr key={r.playerId}>
                            <td className="py-2 pr-3 font-semibold text-white">
                              {r.username}
                            </td>
                            {gameState.roundHistory!.map((rh) => (
                              <td
                                key={rh.roundNumber}
                                className="py-2 px-2 text-right font-mono text-slate-300"
                              >
                                {rh.scores[r.playerId] ?? 0}
                              </td>
                            ))}
                            <td className="py-2 pl-2 text-right font-mono font-bold text-[#f6e09e]">
                              {r.totalScore}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL (Felt Theme Switcher + Sound Mute + Compact Video) */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="glass-panel w-full max-w-md rounded-3xl border border-amber-400/40 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#f6e09e]" />
                <h3 className="text-base font-bold text-white">
                  RummyGo Settings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Felt Theme Switcher */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-200">
                  Table Felt Theme
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {FELT_THEMES.map((theme) => {
                    const active = feltTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => setFeltTheme(theme.id)}
                        className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border text-center transition ${
                          active
                            ? "bg-amber-500/15 border-[#f6e09e] shadow-lg"
                            : "bg-slate-900/70 border-white/10 hover:border-white/25"
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-full bg-gradient-to-br ${theme.swatch} border-2 ${
                            active ? "border-[#f6e09e]" : "border-white/25"
                          } shadow-inner`}
                        />
                        <span className="text-[11px] font-bold text-white leading-tight">
                          {theme.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Audio & Video Preferences */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={toggleMuted}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/10 transition"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    {isMuted ? (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#f6e09e]" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-white">
                        Game Sound Effects
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Card draw, discard, turn chime &amp; win fanfare
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isMuted
                        ? "bg-slate-800 text-slate-400"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {isMuted ? "Muted" : "On"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleCompactVideo}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/10 transition"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    {isCompactVideo ? (
                      <Minimize2 className="w-4 h-4 text-[#f6e09e]" />
                    ) : (
                      <Maximize2 className="w-4 h-4 text-sky-300" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-white">
                        Video Tile Size
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Compact gives extra felt room on smaller screens
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-amber-200 text-[10px] font-bold">
                    {isCompactVideo ? "Compact Video" : "Standard Video"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={togglePokerFaceEnabled}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/10 transition"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <ScanFace
                      className={`w-4 h-4 ${
                        pokerFaceEnabled ? "text-[#f6e09e]" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <div className="text-xs font-bold text-white">
                        Poker Face Meter
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Live on-device vibe badge when your camera is on
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      pokerFaceEnabled
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {pokerFaceEnabled ? "On" : "Off"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DROP CONFIRMATION MODAL (Pool 101: 20/40 pts | Pool 201: 24/48 pts) */}
      {showDropConfirm && gameState && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowDropConfirm(false)}
        >
          <div
            className="glass-panel w-full max-w-sm rounded-3xl border border-red-400/45 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400" />
                <h3 className="text-base font-bold text-white">
                  Confirm Round Drop
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDropConfirm(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to drop out of Round {roundNumber}? You
                will sit out until the next round begins.
              </p>

              <div className="rounded-2xl bg-red-950/40 border border-red-400/35 p-3.5 text-center space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-red-300">
                  {isPlayerFirstDrop
                    ? "Initial (First) Drop"
                    : "Middle Drop"}{" "}
                  • Pool {targetPoints} Rummy
                </div>
                <div className="text-2xl font-black font-mono text-red-200">
                  +{activeDropPenalty} pts
                </div>
                <div className="text-[10px] text-slate-400">
                  Pool {targetPoints} Penalties: First Drop {firstDropPenalty} pts • Middle Drop{" "}
                  {middleDropPenalty} pts
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDropConfirm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-white/10 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDropConfirm(false);
                    onDrop();
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black shadow-lg shadow-red-600/30 transition"
                >
                  Confirm Drop (+{activeDropPenalty} pts)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME RUMMYGO RULES & DROP PENALTIES MODAL */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="glass-panel w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl border border-amber-400/45 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#f6e09e]" />
                <h3 className="text-base font-bold text-white">
                  RummyGo — Pool {targetPoints} Rules
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-300">
              <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-3.5 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#f6e09e]">
                  Valid 13-Card Declaration
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px]">
                  <li>
                    <strong className="text-emerald-300">1st Life (Pure Sequence):</strong>{" "}
                    3+ consecutive cards of the same suit with no jokers.
                  </li>
                  <li>
                    <strong className="text-amber-300">2nd Life (Second Sequence):</strong>{" "}
                    Another Pure or Impure Sequence (jokers allowed).
                  </li>
                  <li>
                    Remaining cards must form valid Sequences or Sets (same rank, different suits).
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl bg-slate-900/80 border border-white/10 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#f6e09e]">
                  Drop Penalties &amp; Scoring
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div
                    className={`rounded-xl p-2.5 border ${
                      !isPool201
                        ? "bg-amber-500/15 border-amber-400/55"
                        : "bg-slate-950/70 border-white/10"
                    }`}
                  >
                    <div className="font-bold text-white text-[11px] mb-1">
                      101 Pool
                    </div>
                    <div className="text-[11px] text-slate-300">
                      First Drop: <strong className="text-amber-300">20 pts</strong>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Middle Drop: <strong className="text-red-300">40 pts</strong>
                    </div>
                  </div>
                  <div
                    className={`rounded-xl p-2.5 border ${
                      isPool201
                        ? "bg-amber-500/15 border-amber-400/55"
                        : "bg-slate-950/70 border-white/10"
                    }`}
                  >
                    <div className="font-bold text-white text-[11px] mb-1">
                      201 Pool
                    </div>
                    <div className="text-[11px] text-slate-300">
                      First Drop: <strong className="text-amber-300">24 pts</strong>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Middle Drop: <strong className="text-red-300">48 pts</strong>
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400">
                  Max deadwood / Wrong Declaration: <strong className="text-red-300">80 pts</strong>. Players reaching{" "}
                  <strong className="text-white">{targetPoints}+ pts</strong> are eliminated.
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-950/35 border border-emerald-400/30 p-3.5 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Closed Joker Rummy Rules
                </div>
                <p className="text-[11px] leading-relaxed">
                  The Wildcard Joker starts face-down (<strong className="text-amber-300">? Closed Joker</strong>). Select 3+ cards forming a Pure Sequence while holding <strong className="text-white">13 cards</strong> (discard first if holding 14) and click <strong className="text-white">Show Pure Life to Unlock Joker</strong>. Until every active player unlocks the Joker, discarded Jokers may be picked from the Open Pile.
                </p>
              </div>

              <div className="rounded-2xl bg-sky-950/35 border border-sky-400/30 p-3.5 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Least Count (7-Card Show) Rules
                </div>
                <p className="text-[11px] leading-relaxed">
                  7 cards each; Jokers = <strong className="text-emerald-300">0</strong>, Ace = <strong className="text-white">1</strong>, 2–10 = face value, J/Q/K = <strong className="text-white">10</strong>. Discard 1+ cards of the same rank: match the Open Card rank to skip drawing, or draw from Closed Deck / Previous Open Card. Call <strong className="text-amber-300">SHOW</strong> before discarding when your hand score is <strong className="text-emerald-300">≤ 5 pts</strong> — Valid Show = <strong className="text-emerald-300">0</strong>, Tied = <strong className="text-amber-300">0 vs +1</strong>, False Show = <strong className="text-rose-300">+50 penalty</strong>!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROUND END / GAME OVER RESULTS MODAL WITH VISUAL HAND REVEAL */}
      {(isRoundEnd || isGameOver) && gameState && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="glass-panel max-w-3xl w-full max-h-[92dvh] overflow-y-auto border border-amber-400/50 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-amber-500/20 border border-amber-400/60 text-[#f6e09e] mb-0.5">
                <Trophy className="w-5 h-5" />
              </div>
              <h2 className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#f6e09e]">
                {isGameOver
                  ? "Match Complete!"
                  : isLeastCountMode
                  ? `Least Count — Round ${roundNumber} Summary`
                  : `Round ${roundNumber} Complete!`}
              </h2>
              <p className="text-slate-300 text-xs sm:text-sm">
                {isGameOver && finalRankings[0] ? (
                  <>
                    Champion:{" "}
                    <strong className="text-white">
                      {finalRankings[0].username}
                    </strong>{" "}
                    ({finalRankings[0].totalScore} / {targetPoints} pts)
                  </>
                ) : (
                  <>
                    Round Winner:{" "}
                    <strong className="text-white">
                      {winnerPlayer?.username || "Winner"}
                    </strong>{" "}
                    (0 pts) • {activeModeSubtitle}
                  </>
                )}
              </p>

              {/* Least Count Show Outcome Banner */}
              {isLeastCountMode && gameState.leastCountShowResult && (
                <div className="pt-1 flex justify-center">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${
                      gameState.leastCountShowResult.outcome === "VALID"
                        ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                        : gameState.leastCountShowResult.outcome === "TIED"
                        ? "bg-amber-500/20 border-amber-400/60 text-amber-200"
                        : "bg-rose-600/25 border-rose-400/70 text-rose-200"
                    }`}
                  >
                    {gameState.leastCountShowResult.outcome === "VALID"
                      ? `Valid Show by ${gameState.leastCountShowResult.callerUsername} (${gameState.leastCountShowResult.callerRawScore} pts)`
                      : gameState.leastCountShowResult.outcome === "TIED"
                      ? `Tied Show by ${gameState.leastCountShowResult.callerUsername} (Caller 0 • Tied +1)`
                      : `False Show by ${gameState.leastCountShowResult.callerUsername} (+50 Penalty!)`}
                  </span>
                </div>
              )}
            </div>

            {/* SHOWDOWN POLAROID PREVIEW & DOWNLOAD / SHARE CARD (100% client-side PNG) */}
            {showdownPolaroid && (
              <div className="rounded-2xl bg-slate-950/70 border border-amber-400/35 p-3 sm:p-3.5 flex flex-col sm:flex-row items-center gap-3.5 shadow-lg">
                <button
                  type="button"
                  onClick={() => setPolaroidExpanded(true)}
                  title="Click to inspect full-size Showdown Polaroid"
                  className="group relative shrink-0 w-28 sm:w-32 rounded-xl overflow-hidden bg-[#f7f3ea] p-1 shadow-[0_10px_25px_rgba(0,0,0,0.6)] border border-amber-200/60 hover:scale-[1.03] transition-transform"
                >
                  <img
                    src={showdownPolaroid.dataUrl}
                    alt={`Showdown Polaroid — ${showdownPolaroid.headline}`}
                    className="w-full h-auto rounded-lg block"
                  />
                  <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded-full bg-slate-950/90 text-[#f6e09e] text-[9px] font-bold uppercase tracking-wider transition">
                      Zoom
                    </span>
                  </span>
                </button>

                <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-300/90">
                      <Camera className="w-3 h-3" />
                      <span>Showdown Polaroid</span>
                      <span className="text-slate-500">•</span>
                      <span className="text-slate-300 font-semibold normal-case tracking-normal">
                        {showdownPolaroid.modeRoundLabel}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white truncate">
                      {showdownPolaroid.headline}
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-slate-400 leading-snug">
                      Captured live on your device with every player&apos;s reaction &amp; Poker Face badge.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => downloadShowdownPolaroid(showdownPolaroid)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 font-black text-[11px] uppercase tracking-wider shadow transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Polaroid (PNG)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSharePolaroid()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-bold text-[11px] uppercase tracking-wider transition"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#f6e09e]" />
                      <span>{polaroidShareFeedback || "Share"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span>
                  {isGameOver
                    ? "Final Standings & Revealed Hands"
                    : `Round ${roundNumber} Scores & Revealed Hands`}
                </span>
                <span className="text-amber-300/90 font-mono">
                  Elimination: {targetPoints}+ pts
                </span>
              </div>

              {finalRankings.map((entry, idx) => {
                const roundInfo = gameState.roundScores?.[entry.playerId];
                const lcOutcome =
                  gameState.leastCountShowResult?.playerOutcomes?.[
                    entry.playerId
                  ];
                const playerObj = gameState.players.find(
                  (p) => p.id === entry.playerId
                );
                const isRoundWinner = entry.playerId === gameState.winnerId;
                const isEliminated = Boolean(
                  playerObj?.isEliminated || entry.totalScore >= targetPoints
                );
                const revealedGroups =
                  gameState.roundRevealedHands?.[entry.playerId] ??
                  (isRoundWinner && gameState.winnerMelds
                    ? gameState.winnerMelds
                    : []);

                return (
                  <div
                    key={entry.playerId}
                    className={`flex flex-col gap-2 p-3 rounded-2xl border ${
                      isGameOver && idx === 0
                        ? "bg-amber-500/15 border-amber-400/55"
                        : lcOutcome?.badge === "FALSE_SHOW"
                        ? "bg-rose-950/55 border-rose-400/60"
                        : isRoundWinner || lcOutcome?.badge === "LOWEST_WINNER"
                        ? "bg-emerald-950/60 border-emerald-500/45"
                        : isEliminated
                        ? "bg-rose-950/35 border-rose-500/40"
                        : "bg-slate-900/75 border-white/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                            idx === 0
                              ? "bg-gradient-to-r from-[#f6e09e] to-[#d4af37] text-slate-950"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white truncate">
                              {entry.username}
                              {entry.playerId === currentUserId ? " (You)" : ""}
                            </span>
                            {isLeastCountMode && lcOutcome ? (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                  lcOutcome.badge === "VALID_SHOW" ||
                                  lcOutcome.badge === "LOWEST_WINNER"
                                    ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                                    : lcOutcome.badge === "TIED_SHOW"
                                    ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                                    : lcOutcome.badge === "FALSE_SHOW"
                                    ? "bg-rose-600/90 border-rose-300/50 text-white"
                                    : "bg-slate-800 border-white/15 text-slate-300"
                                }`}
                              >
                                {lcOutcome.label}
                              </span>
                            ) : (
                              isRoundWinner && (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[9px] font-black uppercase">
                                  Winner
                                </span>
                              )
                            )}
                            {isEliminated && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-600/90 border border-rose-300/40 text-white text-[9px] font-black uppercase tracking-wider">
                                ELIMINATED
                              </span>
                            )}
                          </div>
                          {roundInfo?.reason && (
                            <div className="text-[11px] text-slate-400">
                              {roundInfo.reason}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {roundInfo && (
                          <div
                            className={`text-sm font-mono font-bold ${
                              roundInfo.points === 0
                                ? "text-emerald-400"
                                : "text-red-400"
                            }`}
                          >
                            +{roundInfo.points} pts
                          </div>
                        )}
                        <div className="text-[11px] font-mono text-[#f6e09e]">
                          Total: {entry.totalScore} / {targetPoints}
                        </div>
                      </div>
                    </div>

                    {/* Visual Round-End Hand Reveal */}
                    {revealedGroups.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/10">
                        {isLeastCountMode ? (
                          <div className="flex items-center flex-wrap gap-1.5">
                            {revealedGroups.flat().map((c) => (
                              <Card key={c.id} card={c} size="xs" disabled />
                            ))}
                            {lcOutcome && (
                              <span className="ml-1 px-2 py-0.5 rounded-lg bg-slate-950/80 border border-white/10 text-[10px] font-mono text-slate-300">
                                Hand: {lcOutcome.rawScore} pts
                              </span>
                            )}
                          </div>
                        ) : (
                          revealedGroups.map((group, gIdx) => {
                            const evalRes = ClientEvaluator.evaluateMeld(group);
                            const badge = getMeldBadgeLabel(evalRes.type);
                            return (
                              <div
                                key={gIdx}
                                className="flex flex-col items-start gap-1 bg-slate-950/75 border border-white/10 rounded-xl px-2 py-1.5"
                              >
                                <span
                                  className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full border leading-none ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                                <div className="flex items-center -space-x-2">
                                  {group.map((c) => (
                                    <Card key={c.id} card={c} size="xs" disabled />
                                  ))}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {isRoundEnd && hasMoreRounds && (
                <>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={onNextRound}
                      className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        Start Round {roundNumber + 1}
                        {nextRoundSeconds !== null ? ` (${nextRoundSeconds}s)` : ""}
                      </span>
                    </button>
                  ) : (
                    <div className="flex-1 py-3 px-4 rounded-xl bg-slate-900 border border-white/10 text-center text-xs text-slate-300 font-semibold">
                      {nextRoundSeconds !== null
                        ? `Round ${roundNumber + 1} starting automatically in ${nextRoundSeconds}s...`
                        : `Waiting for host to start Round ${roundNumber + 1}...`}
                    </div>
                  )}
                </>
              )}

              {isGameOver && (
                <>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={onRestartMatch}
                      className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-300 to-[#f6e09e] hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/25"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Play Again (Same Room)</span>
                    </button>
                  ) : (
                    <div className="flex-1 py-3 px-4 rounded-xl bg-slate-900 border border-white/10 text-center text-xs text-slate-300 font-semibold">
                      Waiting for host to start a rematch...
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onReturnToLobby}
                    className="sm:w-auto px-4 py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Lobby</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onExit}
                className="sm:w-auto px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs uppercase tracking-wider transition"
              >
                Leave Table
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL-SIZE SHOWDOWN POLAROID LIGHTBOX */}
      {polaroidExpanded && showdownPolaroid && (
        <div
          className="fixed inset-0 z-[65] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPolaroidExpanded(false)}
        >
          <div
            className="relative max-w-md w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPolaroidExpanded(false)}
              aria-label="Close Polaroid preview"
              className="self-end p-2 rounded-full bg-slate-900/90 border border-white/20 text-slate-200 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={showdownPolaroid.dataUrl}
              alt={`Showdown Polaroid — ${showdownPolaroid.headline}`}
              className="w-full max-h-[76dvh] object-contain rounded-2xl shadow-2xl border border-amber-300/40"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadShowdownPolaroid(showdownPolaroid)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#f6e09e] to-[#d4af37] hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSharePolaroid()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-bold text-xs uppercase tracking-wider transition"
              >
                <Share2 className="w-3.5 h-3.5 text-[#f6e09e]" />
                <span>{polaroidShareFeedback || "Share"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
