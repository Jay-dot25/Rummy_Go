import { Card, GameMode, Rank } from "../types";

export const GAME_MODE_OPTIONS: Array<{
  id: GameMode;
  label: string;
  shortLabel: string;
  subtitle: string;
  handSize: number;
}> = [
  {
    id: "POOL_RUMMY",
    label: "13-Card Rummy",
    shortLabel: "13-Card Rummy",
    subtitle: "Classic Pool 101 / 201 with open wild joker",
    handSize: 13,
  },
  {
    id: "CLOSED_JOKER",
    label: "Closed Joker Rummy",
    shortLabel: "Closed Joker",
    subtitle: "Wild joker hidden until you verify a Pure Sequence",
    handSize: 13,
  },
  {
    id: "LEAST_COUNT",
    label: "Least Count",
    shortLabel: "Least Count",
    subtitle: "7-card fast show — match open rank or call lowest score",
    handSize: 7,
  },
];

/**
 * Deck scaling for all RummyGo modes (server-authoritative):
 * - 2 players -> 1 deck (53 cards)
 * - 3-4 players -> 2 decks (106 cards)
 * - 5-6 players -> 3 decks (159 cards)
 */
export function getDeckCountForPlayerCount(playerCount: number): number {
  if (playerCount <= 2) return 1;
  if (playerCount <= 4) return 2;
  return 3;
}

export function formatDeckCountLabel(deckCount?: number): string {
  const count = deckCount === 1 ? 1 : deckCount === 3 ? 3 : 2;
  return `${count} Deck${count === 1 ? "" : "s"}`;
}

export function formatModeLabel(mode?: GameMode): string {
  switch (mode) {
    case "CLOSED_JOKER":
      return "Closed Joker Rummy";
    case "LEAST_COUNT":
      return "Least Count";
    case "POOL_RUMMY":
    default:
      return "13-Card Rummy";
  }
}

export function formatModeShortLabel(mode?: GameMode): string {
  switch (mode) {
    case "CLOSED_JOKER":
      return "Closed Joker";
    case "LEAST_COUNT":
      return "Least Count";
    case "POOL_RUMMY":
    default:
      return "13-Card Rummy";
  }
}

export function formatTableModeSubtitle(
  mode: GameMode | undefined,
  targetPoints: number = 101
): string {
  if (mode === "CLOSED_JOKER") {
    return `Closed Joker • Pool ${targetPoints}`;
  }
  if (mode === "LEAST_COUNT") {
    return `Least Count • Pool ${targetPoints}`;
  }
  return `Pool ${targetPoints} Rummy`;
}

/**
 * Exact Least Count card point values (mirrors server LeastCountGame.getCardPoints):
 * - Printed Joker & Wildcard Joker = 0
 * - Ace (A) = 1 (unless wild rank -> 0)
 * - 2-10 = face value
 * - J, Q, K = 10
 */
export function getLeastCountCardPoints(card: Card, wildRank?: Rank): number {
  if (
    card.isPrintedJoker ||
    card.rank === "PRINTED_JOKER" ||
    card.isWildJoker ||
    (wildRank && card.rank === wildRank)
  ) {
    return 0;
  }
  if (card.rank === "A") return 1;
  if (card.rank === "J" || card.rank === "Q" || card.rank === "K") return 10;
  const n = parseInt(card.rank, 10);
  return Number.isNaN(n) ? 10 : n;
}

export function calculateLeastCountHandScore(
  cards: Card[],
  wildRank?: Rank
): number {
  return cards.reduce(
    (sum, c) => sum + getLeastCountCardPoints(c, wildRank),
    0
  );
}
