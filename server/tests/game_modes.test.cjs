/**
 * Comprehensive Unit & Integration Tests for:
 *  - Part 1: Room Creation & Mode Selection (POOL_RUMMY | CLOSED_JOKER | LEAST_COUNT)
 *  - Part 2: CLOSED_JOKER (Server-authoritative hidden joker, Pure Sequence AUTO-VERIFY at
 *            deal & on 13-card discard — no peer approval, Open Pile Joker pickup unlock/lock)
 *  - Part 3: LEAST_COUNT (7-card deal, exact point values, Rule A matching multi-discard &
 *            0-card auto-show, Rule B MUST_DRAW from Closed Deck w/ reshuffle or previousOpenCard
 *            including Jokers, Valid/Tied/False Show scoring, Pool 101/201 elimination)
 */
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "dekko-test-jwt-secret-key-2026";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const express = require("express");
const { Server } = require("socket.io");
const { io: ioClient } = require("socket.io-client");

const { Game } = require("../dist/engine/Game");
const { LeastCountGame } = require("../dist/engine/LeastCountGame");
const { prisma } = require("../dist/db/prisma");
const { generateToken } = require("../dist/routes/auth");
const { RoomManager } = require("../dist/socket/roomManager");
const { roomsRouter } = require("../dist/routes/rooms");

// Load client/src/lib/gameModes.ts to verify client/server Least Count point parity
function loadClientGameModes() {
  const filePath = path.resolve(__dirname, "../../client/src/lib/gameModes.ts");
  const source = fs.readFileSync(filePath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(transpiled, { module: mod, exports: mod.exports, require }, { filename: filePath });
  return mod.exports;
}

const ClientGameModes = loadClientGameModes();

let cardSeq = 1;
function mkCard(suit, rank, opts = {}) {
  const isPrintedJoker = Boolean(opts.isPrintedJoker || rank === "PRINTED_JOKER");
  const isWildJoker = Boolean(!isPrintedJoker && opts.isWildJoker);
  return {
    id: opts.id || `T_${suit[0]}_${rank}_${cardSeq++}`,
    suit: isPrintedJoker ? "JOKER" : suit,
    rank: isPrintedJoker ? "PRINTED_JOKER" : rank,
    isWildJoker,
    isPrintedJoker,
    deckIndex: opts.deckIndex || 1,
  };
}

function addTestPlayers(game, count) {
  for (let i = 0; i < count; i++) {
    game.addPlayer(`p${i + 1}`, `Player${i + 1}`, "", i + 1);
  }
}

// Deterministic 13-card hand of a single rank (no possible Pure Sequence) and a
// full unlock-state reset — makes CLOSED_JOKER "locked" assertions flake-proof
// regardless of the cryptographically random deal.
function junkHand(prefix, count = 13) {
  const suits = ["CLUBS", "DIAMONDS", "HEARTS", "SPADES"];
  const hand = [];
  for (let i = 0; i < count; i++) {
    hand.push(mkCard(suits[i % 4], "9", { id: `${prefix}_JUNK_${i}` }));
  }
  return hand;
}

function forceJunkHands(game) {
  for (const p of game.players.values()) {
    p.hand = junkHand(p.id, 13);
  }
  game.jokerUnlockedPlayerIds.clear();
  game.jokerRevealedToAll = false;
}

function waitForEvent(socket, eventName, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}"`));
    }, timeoutMs);
    const handler = (payload) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(payload);
      }
    };
    socket.on(eventName, handler);
  });
}

// ============================================================================
// PART 2: CLOSED_JOKER ENGINE UNIT TESTS
// ============================================================================

test("CLOSED_JOKER: wildJoker is server-masked for locked players with zero leaks", () => {
  const game = new Game("g_cj_mask", "r_cj_mask", "CJMASK", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 3);
  game.startRound();
  forceJunkHands(game);

  // Pick a deterministic wildRank = "7" and inject a 7♠ into p1's hand & open discard pile
  game.wildJoker = mkCard("HEARTS", "7", { id: "WJ_7H", isWildJoker: true });
  game.wildRank = "7";
  const p1 = game.players.get("p1");
  const injectedWildInHand = mkCard("SPADES", "7", { id: "P1_7S", isWildJoker: true });
  p1.hand[0] = injectedWildInHand;
  game.discardPile.push(mkCard("CLUBS", "7", { id: "OPEN_7C", isWildJoker: true }));

  const lockedStateP1 = game.getPublicStateForPlayer("p1");
  assert.strictEqual(lockedStateP1.gameMode, "CLOSED_JOKER");
  assert.strictEqual(lockedStateP1.wildJoker, null, "Locked player MUST receive wildJoker: null");
  assert.strictEqual(lockedStateP1.wildRank, undefined, "Locked player MUST NOT receive wildRank");
  assert.strictEqual(lockedStateP1.wildJokerHidden, true);
  assert.strictEqual(lockedStateP1.jokerRevealedToAll, false);
  assert.strictEqual(
    lockedStateP1.topDiscardCard.isWildJoker,
    false,
    "Top discard card MUST NOT leak rank-based isWildJoker flag to locked player"
  );

  const lockedHandP1 = game.getPrivateHandForPlayer("p1");
  const handCard7 = lockedHandP1.find((c) => c.id === "P1_7S");
  assert.ok(handCard7);
  assert.strictEqual(
    handCard7.isWildJoker,
    false,
    "Private hand card MUST NOT leak rank-based isWildJoker flag to locked player"
  );

  game.stopTimer();
});

test("CLOSED_JOKER: Pure Sequence on initial deal auto-unlocks at round start (no peer approval)", () => {
  const game = new Game("g_cj_deal_unlock", "r_cj_deal_unlock", "CJDEAL", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);

  // Deterministic deal: p1 is dealt a Pure Sequence; p2 is dealt only rank-9 junk
  const { Deck } = require("../dist/engine/Deck");
  const originalDeal = Deck.prototype.deal;
  const suits = ["CLUBS", "DIAMONDS", "HEARTS", "SPADES"];
  Deck.prototype.deal = function () {
    const p1 = [
      mkCard("SPADES", "4", { id: "D_PURE_4S" }),
      mkCard("SPADES", "5", { id: "D_PURE_5S" }),
      mkCard("SPADES", "6", { id: "D_PURE_6S" }),
    ];
    for (let i = 0; i < 10; i++) {
      p1.push(mkCard(suits[i % 4], "9", { id: `D_P1_JUNK_${i}` }));
    }
    const p2 = [];
    for (let i = 0; i < 13; i++) {
      p2.push(mkCard(suits[i % 4], "9", { id: `D_P2_JUNK_${i}` }));
    }
    return { hands: [p1, p2] };
  };
  try {
    game.startRound();
  } finally {
    Deck.prototype.deal = originalDeal;
  }

  // p1 auto-unlocked at deal (sees joker + is flagged publicly); p2 stays locked
  const p1State = game.getPublicStateForPlayer("p1");
  const p2State = game.getPublicStateForPlayer("p2");
  assert.strictEqual(p1State.wildJokerHidden, false, "Pure Sequence on deal MUST auto-unlock the Wildcard Joker");
  assert.ok(p1State.wildJoker !== null);
  assert.strictEqual(
    p1State.players.find((p) => p.id === "p1").jokerUnlocked,
    true,
    "Public player state MUST expose jokerUnlocked: true for the auto-unlocked player"
  );
  assert.strictEqual(p2State.wildJokerHidden, true);
  assert.strictEqual(p2State.wildJoker, null);
  assert.strictEqual(
    p2State.players.find((p) => p.id === "p2").jokerUnlocked,
    false
  );
  assert.strictEqual(
    p2State.players.find((p) => p.id === "p1").jokerUnlocked,
    true,
    "Opponents MUST see the unlocked player's jokerUnlocked flag (red dot source)"
  );

  // p1's private hand carries the real wild-joker flags
  const p1Private = game.getPrivateHandForPlayer("p1");
  assert.strictEqual(p1Private.length, 13);

  game.stopTimer();
});

test("CLOSED_JOKER: completing a Pure Sequence auto-unlocks after discarding down to 13 cards (no peer approval)", () => {
  const game = new Game("g_cj_auto_unlock", "r_cj_auto_unlock", "CJAUTO", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 3);
  game.startRound();
  forceJunkHands(game);

  game.wildJoker = mkCard("CLUBS", "Q", { id: "WJ_QC", isWildJoker: true });
  game.wildRank = "Q";

  const activeId = game.getCurrentTurnPlayerId();
  const pl = game.players.get(activeId);
  pl.hand[0] = mkCard("SPADES", "4", { id: "A_4S" });
  pl.hand[1] = mkCard("SPADES", "5", { id: "A_5S" });
  pl.hand[2] = mkCard("SPADES", "6", { id: "A_6S" });
  pl.hand[3] = mkCard("DIAMONDS", "9", { id: "A_9D" }); // discard bait
  game.discardPile.push(mkCard("SPADES", "7", { id: "OPEN_7S" }));

  // Draw a 14th card -> STILL locked (unlock only at 13 cards)
  game.drawCard(activeId, "CLOSED");
  assert.strictEqual(pl.hand.length, 14);
  assert.strictEqual(game.jokerUnlockedPlayerIds.has(activeId), false, "No unlock while holding 14 cards");
  assert.strictEqual(game.getPublicStateForPlayer(activeId).wildJokerHidden, true);

  // Discard back down to 13 cards -> server auto-verifies -> Wildcard Joker unlocked
  game.discardCard(activeId, "A_9D");
  assert.strictEqual(pl.hand.length, 13);
  assert.strictEqual(game.jokerUnlockedPlayerIds.has(activeId), true, "Pure Sequence at 13 cards MUST auto-unlock");

  const unlockedView = game.getPublicStateForPlayer(activeId);
  assert.strictEqual(unlockedView.wildJokerHidden, false);
  assert.ok(unlockedView.wildJoker !== null);
  assert.strictEqual(
    unlockedView.players.find((p) => p.id === activeId).jokerUnlocked,
    true
  );

  // Every opponent stays locked and cannot see the joker
  const opponentId = game.turnOrder.find((id) => id !== activeId);
  const opponentView = game.getPublicStateForPlayer(opponentId);
  assert.strictEqual(opponentView.wildJokerHidden, true);
  assert.strictEqual(opponentView.wildJoker, null);
  assert.strictEqual(
    opponentView.players.find((p) => p.id === activeId).jokerUnlocked,
    true,
    "Opponents see the unlocked player flagged (red dot) without seeing the joker"
  );

  game.stopTimer();
});

test("CLOSED_JOKER: once every active player auto-unlocks, jokerRevealedToAll flips true", () => {
  const game = new Game("g_cj_reveal_all", "r_cj_reveal_all", "CJRVALL", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);
  game.startRound();
  forceJunkHands(game);

  game.wildJoker = mkCard("CLUBS", "Q", { id: "WJ_QC", isWildJoker: true });
  game.wildRank = "Q";

  const firstId = game.getCurrentTurnPlayerId();
  const secondId = game.turnOrder.find((id) => id !== firstId);
  const fh = game.players.get(firstId).hand;
  fh[0] = mkCard("HEARTS", "A", { id: "F_AH" });
  fh[1] = mkCard("HEARTS", "2", { id: "F_2H" });
  fh[2] = mkCard("HEARTS", "3", { id: "F_3H" });
  fh[3] = mkCard("CLUBS", "8", { id: "F_8C" });
  const sh = game.players.get(secondId).hand;
  sh[0] = mkCard("DIAMONDS", "J", { id: "S_JD" });
  sh[1] = mkCard("DIAMONDS", "Q", { id: "S_QD", isWildJoker: true }); // natural Q, valid in pure sequence
  sh[2] = mkCard("DIAMONDS", "K", { id: "S_KD" });
  sh[3] = mkCard("CLUBS", "8", { id: "S_8C" });

  game.drawCard(firstId, "CLOSED");
  game.discardCard(firstId, "F_8C");
  assert.strictEqual(game.jokerRevealedToAll, false, "One of two unlocked must NOT reveal to all");
  assert.strictEqual(game.getPublicStateForPlayer(secondId).wildJokerHidden, true);

  game.drawCard(secondId, "CLOSED");
  game.discardCard(secondId, "S_8C");
  assert.strictEqual(game.jokerRevealedToAll, true, "All active players unlocked => jokerRevealedToAll");
  const st = game.getPublicStateForPlayer(secondId);
  assert.strictEqual(st.jokerRevealedToAll, true);
  assert.strictEqual(st.wildJokerHidden, false);
  assert.ok(st.wildJoker !== null);

  game.stopTimer();
});

test("CLOSED_JOKER: Open Pile Joker pickup is ALLOWED until jokerRevealedToAll === true, then LOCKED", () => {
  const game = new Game("g_cj_open", "r_cj_open", "CJOPEN", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);
  game.startRound();
  forceJunkHands(game);

  game.wildJoker = mkCard("SPADES", "5", { id: "WJ_5S", isWildJoker: true });
  game.wildRank = "5";

  // Advance past Turn 0 so the standard Turn-1 initial-open-joker exception is NOT in play
  game.turnCount = 3;
  game.isInitialOpenCard = false;

  const firstId = game.getCurrentTurnPlayerId();
  const secondId = game.turnOrder.find((id) => id !== firstId);

  // Put a discarded Printed Joker on top of Open Pile while jokerRevealedToAll === false
  const discardedPJ = mkCard("JOKER", "PRINTED_JOKER", {
    id: "DISC_PJ",
    isPrintedJoker: true,
  });
  game.discardPile.push(discardedPJ);
  assert.strictEqual(game.jokerRevealedToAll, false);

  // MUST ALLOW picking Printed Joker from Open Pile while !jokerRevealedToAll
  const drawRes = game.drawCard(firstId, "DISCARD");
  assert.strictEqual(drawRes.drawnCard.id, "DISC_PJ");

  // Discard a non-joker card to advance turn to secondId
  const nonJoker = game.players.get(firstId).hand.find((c) => !c.isPrintedJoker && c.rank !== "5");
  game.discardCard(firstId, nonJoker.id);

  // Now put a discarded Wildcard Joker (5♥) on Open Pile while still !jokerRevealedToAll
  const discardedWild = mkCard("HEARTS", "5", { id: "DISC_5H", isWildJoker: true });
  game.discardPile.push(discardedWild);

  // MUST ALLOW picking Wildcard Joker too while !jokerRevealedToAll
  const drawWildRes = game.drawCard(secondId, "DISCARD");
  assert.strictEqual(drawWildRes.drawnCard.id, "DISC_5H");

  // Discard non-joker back to firstId
  const nonJoker2 = game.players.get(secondId).hand.find((c) => !c.isPrintedJoker && c.rank !== "5");
  game.discardCard(secondId, nonJoker2.id);

  // Now unlock BOTH players via deal-time auto-verify rules: draw, then discard with a Pure
  // Sequence in hand (it is firstId's turn again after the draw/discard cycle above).
  for (const pid of [firstId, secondId]) {
    const pl = game.players.get(pid);
    pl.hand[0] = mkCard("CLUBS", "2", { id: `${pid}_2C` });
    pl.hand[1] = mkCard("CLUBS", "3", { id: `${pid}_3C` });
    pl.hand[2] = mkCard("CLUBS", "4", { id: `${pid}_4C` });
    pl.hand[3] = mkCard("DIAMONDS", "8", { id: `${pid}_8D` }); // discard bait
  }
  game.drawCard(firstId, "CLOSED");
  game.discardCard(firstId, `${firstId}_8D`);
  game.drawCard(secondId, "CLOSED");
  game.discardCard(secondId, `${secondId}_8D`);
  assert.strictEqual(game.jokerRevealedToAll, true);

  // Put another discarded Wildcard Joker on top of Open Pile -> MUST NOW BE LOCKED!
  game.discardPile.push(mkCard("DIAMONDS", "5", { id: "DISC_5D", isWildJoker: true }));
  assert.throws(
    () => game.drawCard(firstId, "DISCARD"),
    /Cannot pick a Joker from the Open Pile/i
  );

  // Put a discarded Printed Joker -> MUST ALSO BE LOCKED!
  game.discardPile.push(
    mkCard("JOKER", "PRINTED_JOKER", { id: "DISC_PJ2", isPrintedJoker: true })
  );
  assert.throws(
    () => game.drawCard(firstId, "DISCARD"),
    /Cannot pick a Joker from the Open Pile/i
  );

  game.stopTimer();
});

test("CLOSED_JOKER: Joker stays locked at 14 cards; auto-unlocks once discarded down to 13", () => {
  const game = new Game("g_cj_13only", "r_cj_13only", "CJ13C", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);
  game.startRound();
  forceJunkHands(game);

  game.wildJoker = mkCard("HEARTS", "K", { id: "WJ_KH", isWildJoker: true });
  game.wildRank = "K";

  const activeId = game.getCurrentTurnPlayerId();
  const activePlayer = game.players.get(activeId);

  // Active player holds 4♠, 5♠ and will draw the 6♠ on top of the Open Pile to complete
  // a Pure Sequence — but only once they discard back down to 13 cards.
  activePlayer.hand[0] = mkCard("SPADES", "4", { id: "C14_4S" });
  activePlayer.hand[1] = mkCard("SPADES", "5", { id: "C14_5S" });
  activePlayer.hand[2] = mkCard("CLUBS", "9", { id: "C14_9C" });
  game.discardPile.push(mkCard("SPADES", "6", { id: "C14_6S" }));

  // Draw the 14th card -> even with a Pure Sequence in hand, still locked at 14 cards
  game.drawCard(activeId, "DISCARD");
  assert.strictEqual(activePlayer.hand.length, 14);
  assert.strictEqual(game.jokerUnlockedPlayerIds.has(activeId), false);
  assert.strictEqual(game.getPublicStateForPlayer(activeId).wildJokerHidden, true);

  // Discard 1 card down to 13 -> auto-verify runs -> Wildcard Joker unlocked
  game.discardCard(activeId, "C14_9C");
  assert.strictEqual(activePlayer.hand.length, 13);
  assert.strictEqual(game.jokerUnlockedPlayerIds.has(activeId), true);
  const st = game.getPublicStateForPlayer(activeId);
  assert.strictEqual(st.wildJokerHidden, false);
  assert.strictEqual(st.wildJoker.id, "WJ_KH");
  assert.strictEqual(
    st.players.find((p) => p.id === activeId).jokerUnlocked,
    true
  );

  game.stopTimer();
});

test("CLOSED_JOKER: preserves Pool 201 drop penalties (24 / 48) and reveals wildJoker at ROUND_END", () => {
  const game = new Game("g_cj_201", "r_cj_201", "CJ201", {
    gameMode: "CLOSED_JOKER",
    targetPoints: 201,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);
  game.startRound();

  const firstId = game.getCurrentTurnPlayerId();
  const res = game.drop(firstId);
  assert.strictEqual(res.penalty, 24, "201 Pool first drop in CLOSED_JOKER must be 24 pts");
  assert.strictEqual(game.status, "ROUND_END");

  // At ROUND_END, even a locked player now sees the real wildJoker!
  const endState = game.getPublicStateForPlayer(firstId);
  assert.strictEqual(endState.wildJokerHidden, false);
  assert.ok(endState.wildJoker !== null);

  game.stopTimer();
});

// ============================================================================
// PART 3: LEAST_COUNT ENGINE UNIT TESTS
// ============================================================================

test("LEAST_COUNT: deals 7 cards, scales decks (1 for 2P, 2 for 3-4P, 3 for 5-6P), forbids drop, and matches client/server point values", () => {
  // 2 players -> 1 deck (53 cards)
  const g2 = new LeastCountGame("g_lc_2", "r_lc_2", "LC2P", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(g2, 2);
  g2.startRound();
  const st2 = g2.getPublicState();
  assert.strictEqual(st2.deckCount, 1);
  assert.strictEqual(
    st2.closedDeckCount,
    53 - 2 * 7 - 2,
    "2-player Least Count (1 deck = 53 cards) must start with 37 cards in closedDeck"
  );
  g2.stopTimer();

  // 3 players -> 2 decks (106 cards)
  const g3 = new LeastCountGame("g_lc_3", "r_lc_3", "LC3P", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(g3, 3);
  g3.startRound();

  const st3 = g3.getPublicState();
  assert.strictEqual(st3.gameMode, "LEAST_COUNT");
  assert.strictEqual(st3.deckCount, 2);
  assert.strictEqual(st3.turnPhase, "DISCARD");
  assert.ok(st3.wildJoker !== null);
  assert.ok(st3.topDiscardCard !== null);
  assert.strictEqual(
    st3.closedDeckCount,
    106 - 3 * 7 - 2,
    "3-player Least Count (2 decks = 106 cards) must start with 83 cards in closedDeck"
  );
  const g3ClosedIds = new Set(g3.deck.getRemainingCards().map((c) => c.id));
  assert.strictEqual(g3ClosedIds.has(st3.wildJoker.id), false, "Wildcard Joker removed from closedDeck");
  assert.strictEqual(g3ClosedIds.has(st3.topDiscardCard.id), false, "Open Card removed from closedDeck");
  for (const p of st3.players) {
    assert.strictEqual(p.cardCount, 7, "Each Least Count player must receive 7 cards");
  }
  assert.throws(() => g3.drop("p1"), /Drop is not available in Least Count mode/i);
  g3.stopTimer();

  // 4 players -> 2 decks (106 cards)
  const g4 = new LeastCountGame("g_lc_4", "r_lc_4", "LC4P", {
    targetPoints: 201,
    tossDurationMs: 0,
  });
  addTestPlayers(g4, 4);
  g4.startRound();
  const st4 = g4.getPublicState();
  assert.strictEqual(st4.deckCount, 2);
  assert.strictEqual(
    st4.closedDeckCount,
    106 - 4 * 7 - 2,
    "4-player Least Count (2 decks = 106 cards) must start with 76 cards in closedDeck"
  );
  const g4ClosedIds = new Set(g4.deck.getRemainingCards().map((c) => c.id));
  assert.strictEqual(g4ClosedIds.has(st4.wildJoker.id), false, "Wildcard Joker removed from closedDeck");
  assert.strictEqual(g4ClosedIds.has(st4.topDiscardCard.id), false, "Open Card removed from closedDeck");
  g4.stopTimer();

  // 5 players -> 3 decks (159 cards)
  const g5 = new LeastCountGame("g_lc_5", "r_lc_5", "LC5P", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(g5, 5);
  g5.startRound();
  const st5 = g5.getPublicState();
  assert.strictEqual(st5.deckCount, 3);
  assert.strictEqual(
    st5.closedDeckCount,
    159 - 5 * 7 - 2,
    "5-player Least Count (3 decks = 159 cards) must start with 122 cards in closedDeck"
  );
  g5.stopTimer();

  // 6 players -> 3 decks (159 cards)
  const g6 = new LeastCountGame("g_lc_6", "r_lc_6", "LC6P", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(g6, 6);
  g6.startRound();
  const st6 = g6.getPublicState();
  assert.strictEqual(st6.deckCount, 3);
  assert.strictEqual(
    st6.closedDeckCount,
    159 - 6 * 7 - 2,
    "6-player Least Count (3 decks = 159 cards) must start with 115 cards in closedDeck"
  );
  g6.stopTimer();

  // Exact card scoring + Client/Server parity
  const wildRank = "7";
  const samples = [
    { card: mkCard("JOKER", "PRINTED_JOKER", { isPrintedJoker: true }), expected: 0 },
    { card: mkCard("HEARTS", "7", { isWildJoker: true }), expected: 0 },
    { card: mkCard("SPADES", "A"), expected: 1 },
    { card: mkCard("CLUBS", "2"), expected: 2 },
    { card: mkCard("DIAMONDS", "10"), expected: 10 },
    { card: mkCard("SPADES", "J"), expected: 10 },
    { card: mkCard("HEARTS", "Q"), expected: 10 },
    { card: mkCard("CLUBS", "K"), expected: 10 },
  ];
  for (const { card, expected } of samples) {
    assert.strictEqual(
      LeastCountGame.getCardPoints(card, wildRank),
      expected,
      `Server score for ${card.rank} should be ${expected}`
    );
    assert.strictEqual(
      ClientGameModes.getLeastCountCardPoints(card, wildRank),
      expected,
      `Client score for ${card.rank} should be ${expected}`
    );
  }
  // Wild Ace = 0
  const aceCard = mkCard("SPADES", "A", { isWildJoker: true });
  assert.strictEqual(LeastCountGame.getCardPoints(aceCard, "A"), 0);
  assert.strictEqual(ClientGameModes.getLeastCountCardPoints(aceCard, "A"), 0);
});

test("LEAST_COUNT: Rule A (matching same-rank multi-discard skips draw) + 0-card auto Valid Show", () => {
  const game = new LeastCountGame("g_lc_ruleA", "r_lc_ruleA", "LCRULA", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);
  game.startRound();

  game.wildRank = "K";
  const p1Id = game.getCurrentTurnPlayerId();
  const p2Id = game.turnOrder.find((id) => id !== p1Id);
  const p1 = game.players.get(p1Id);
  const p2 = game.players.get(p2Id);

  // Set Open Card to 8♥
  game.discardPile = [mkCard("HEARTS", "8", { id: "OPEN_8H" })];

  // Give p1 two 8s + a 4♣; reject mixed ranks first
  p1.hand = [
    mkCard("SPADES", "8", { id: "P1_8S" }),
    mkCard("CLUBS", "8", { id: "P1_8C" }),
    mkCard("CLUBS", "4", { id: "P1_4C" }),
  ];
  p2.hand = [
    mkCard("DIAMONDS", "4", { id: "P2_4D" }),
    mkCard("HEARTS", "9", { id: "P2_9H" }),
  ];

  // Mixed ranks MUST throw
  assert.throws(
    () => game.discardCards(p1Id, ["P1_8S", "P1_4C"]),
    /exact same rank/i
  );

  // Matching multi-card discard (two 8s on top of 8♥) -> Rule A: NO draw, turn advances directly to p2!
  const res1 = game.discardCards(p1Id, ["P1_8S", "P1_8C"]);
  assert.strictEqual(res1.matchedOpenCard, true);
  assert.strictEqual(res1.autoShowTriggered, false);
  assert.strictEqual(p1.hand.length, 1);
  assert.strictEqual(game.getCurrentTurnPlayerId(), p2Id);
  assert.strictEqual(game.getPublicState().turnPhase, "DISCARD");

  // Now put 4♠ on top of Open Pile and let p1 discard their LAST card (4♣) -> 0 cards left auto-triggers Valid Show!
  game.currentTurnIndex = game.turnOrder.indexOf(p1Id);
  game.discardPile.push(mkCard("SPADES", "4", { id: "OPEN_4S" }));
  const res2 = game.discardCards(p1Id, ["P1_4C"]);
  assert.strictEqual(res2.matchedOpenCard, true);
  assert.strictEqual(res2.autoShowTriggered, true);
  assert.strictEqual(game.status, "ROUND_END");
  assert.strictEqual(game.winnerId, p1Id);
  assert.strictEqual(res2.publicState.roundScores[p1Id].points, 0);
  assert.strictEqual(res2.publicState.roundScores[p2Id].points, 13); // 4 + 9 = 13

  game.stopTimer();
});

test("LEAST_COUNT: Rule B (non-matching discard -> MUST_DRAW from previousOpenCard even if Joker, OR Closed Deck w/ reshuffle)", () => {
  const game = new LeastCountGame("g_lc_ruleB", "r_lc_ruleB", "LCRULB", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(game, 2);
  game.startRound();

  game.wildRank = "3";
  const p1Id = game.getCurrentTurnPlayerId();
  const p2Id = game.turnOrder.find((id) => id !== p1Id);
  const p1 = game.players.get(p1Id);
  const p2 = game.players.get(p2Id);

  // Top Open Card is a Printed Joker!
  const openPJ = mkCard("JOKER", "PRINTED_JOKER", { id: "OPEN_PJ", isPrintedJoker: true });
  game.discardPile = [mkCard("CLUBS", "2", { id: "OLD_2C" }), openPJ];

  p1.hand = [
    mkCard("SPADES", "10", { id: "P1_10S" }),
    mkCard("HEARTS", "10", { id: "P1_10H" }),
    mkCard("DIAMONDS", "5", { id: "P1_5D" }),
  ];
  p2.hand = [
    mkCard("CLUBS", "9", { id: "P2_9C" }),
    mkCard("SPADES", "6", { id: "P2_6S" }),
  ];

  // p1 discards a single 10 (does NOT match Printed Joker) -> Rule B: MUST_DRAW
  // NOTE: multi-card discard only applies to Open-Card rank matches, so this uses exactly 1 card.
  const dRes = game.discardCards(p1Id, ["P1_10S"]);
  assert.strictEqual(dRes.matchedOpenCard, false);
  assert.strictEqual(dRes.publicState.turnPhase, "MUST_DRAW");
  assert.strictEqual(dRes.publicState.previousOpenCard.id, "OPEN_PJ");
  assert.strictEqual(game.getCurrentTurnPlayerId(), p1Id);

  // Cannot call SHOW or discard again during MUST_DRAW
  assert.throws(() => game.callShow(p1Id), /MUST_DRAW/i);
  assert.throws(() => game.discardCards(p1Id, ["P1_5D"]), /MUST_DRAW/i);

  // p1 picks previousOpenCard (Printed Joker!) -> ALLOWED in Least Count!
  const pickRes = game.drawCard(p1Id, "DISCARD");
  assert.strictEqual(pickRes.drawnCard.id, "OPEN_PJ");
  assert.strictEqual(p1.hand.some((c) => c.id === "OPEN_PJ"), true);
  assert.strictEqual(game.getCurrentTurnPlayerId(), p2Id);
  assert.strictEqual(game.getPublicState().turnPhase, "DISCARD");

  // Test Closed Deck auto-reshuffle when closed deck is empty:
  // Drain closed deck completely, keep several cards in discard pile
  while (game.deck.count > 0) game.deck.draw();
  assert.strictEqual(game.deck.count, 0);
  const dRes2 = game.discardCards(p2Id, ["P2_9C"]);
  assert.strictEqual(dRes2.publicState.turnPhase, "MUST_DRAW");
  const closedDraw = game.drawCard(p2Id, "CLOSED");
  assert.ok(closedDraw.drawnCard, "Closed Deck must auto-reshuffle discard pile when empty");
  assert.strictEqual(game.getCurrentTurnPlayerId(), p1Id);

  game.stopTimer();
});

test("LEAST_COUNT: callShow rejects score > 5 and resolves Valid Show (0), Tied Show (0 vs +1), False Show (+50 vs 0) when score <= 5, plus Pool 101 Elimination", () => {
  // 0) REJECT SHOW when caller hand score > 5 (e.g., 6 pts and 8 pts)
  const gReject = new LeastCountGame("g_lc_rej", "r_lc_rej", "LCREJ5", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(gReject, 2);
  gReject.startRound();
  gReject.wildRank = "K";
  const rTurn = gReject.getCurrentTurnPlayerId();
  gReject.players.get(rTurn).hand = [mkCard("SPADES", "6")]; // raw = 6 (> 5)
  assert.throws(
    () => gReject.callShow(rTurn),
    /You can only press Show when your score is 5 points or less\./
  );
  assert.strictEqual(gReject.status, "PLAYING");

  gReject.players.get(rTurn).hand = [mkCard("HEARTS", "4"), mkCard("CLUBS", "4")]; // raw = 8 (> 5)
  assert.throws(
    () => gReject.callShow(rTurn),
    /You can only press Show when your score is 5 points or less\./
  );
  assert.strictEqual(gReject.status, "PLAYING");
  gReject.stopTimer();

  // 1) VALID SHOW (Caller strictly lowest with score <= 5, including boundary score 5)
  const gValid = new LeastCountGame("g_lc_v", "r_lc_v", "LCVALD", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(gValid, 3);
  gValid.startRound();
  gValid.wildRank = "2";
  const vTurn = gValid.getCurrentTurnPlayerId();
  const [vOther1, vOther2] = gValid.turnOrder.filter((id) => id !== vTurn);

  gValid.players.get(vTurn).hand = [
    mkCard("SPADES", "A"), // 1
    mkCard("HEARTS", "2", { isWildJoker: true }), // 0
  ]; // raw = 1 (<= 5)
  gValid.players.get(vOther1).hand = [mkCard("CLUBS", "5")]; // raw = 5
  gValid.players.get(vOther2).hand = [mkCard("DIAMONDS", "K"), mkCard("SPADES", "4")]; // raw = 14

  const vRes = gValid.callShow(vTurn);
  assert.strictEqual(vRes.publicState.leastCountShowResult.outcome, "VALID");
  assert.strictEqual(vRes.publicState.roundScores[vTurn].points, 0);
  assert.strictEqual(vRes.publicState.roundScores[vOther1].points, 5);
  assert.strictEqual(vRes.publicState.roundScores[vOther2].points, 14);
  gValid.stopTimer();

  // 2) TIED SHOW (Caller tied for lowest with score <= 5 -> Caller 0, Tied player +1, Higher player exact sum)
  const gTied = new LeastCountGame("g_lc_t", "r_lc_t", "LCTIED", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(gTied, 3);
  gTied.startRound();
  gTied.wildRank = "9";
  const tTurn = gTied.getCurrentTurnPlayerId();
  const [tTied, tHigh] = gTied.turnOrder.filter((id) => id !== tTurn);

  gTied.players.get(tTurn).hand = [mkCard("SPADES", "4")]; // 4 (<= 5)
  gTied.players.get(tTied).hand = [mkCard("HEARTS", "3"), mkCard("CLUBS", "A")]; // 4 (tied!)
  gTied.players.get(tHigh).hand = [mkCard("DIAMONDS", "Q"), mkCard("SPADES", "5")]; // 15

  const tRes = gTied.callShow(tTurn);
  assert.strictEqual(tRes.publicState.leastCountShowResult.outcome, "TIED");
  assert.strictEqual(tRes.publicState.roundScores[tTurn].points, 0);
  assert.strictEqual(tRes.publicState.roundScores[tTied].points, 1);
  assert.strictEqual(tRes.publicState.roundScores[tHigh].points, 15);
  assert.strictEqual(
    tRes.publicState.leastCountShowResult.playerOutcomes[tTied].badge,
    "TIED_SHOW"
  );
  gTied.stopTimer();

  // 3) FALSE SHOW (Caller score == 5 <= 5, but opponent strictly lower (3) -> Caller +50, Lowest 0) + Pool 101 Elimination!
  const gFalse = new LeastCountGame("g_lc_f", "r_lc_f", "LCFALS", {
    targetPoints: 101,
    tossDurationMs: 0,
  });
  addTestPlayers(gFalse, 2);
  gFalse.startRound();
  gFalse.wildRank = "6";
  const fTurn = gFalse.getCurrentTurnPlayerId();
  const fOpp = gFalse.turnOrder.find((id) => id !== fTurn);

  // Give caller 60 existing points so +50 false show -> 110 >= 101 -> ELIMINATED & GAME_OVER!
  gFalse.players.get(fTurn).totalScore = 60;
  gFalse.players.get(fTurn).hand = [mkCard("SPADES", "5")]; // raw = 5 (boundary <= 5 allowed)
  gFalse.players.get(fOpp).hand = [mkCard("HEARTS", "3")]; // raw = 3 (strictly lower!)

  const fRes = gFalse.callShow(fTurn);
  assert.strictEqual(fRes.publicState.leastCountShowResult.outcome, "FALSE");
  assert.strictEqual(fRes.publicState.roundScores[fTurn].points, 50);
  assert.strictEqual(fRes.publicState.roundScores[fOpp].points, 0);
  assert.strictEqual(gFalse.players.get(fTurn).totalScore, 110);
  assert.strictEqual(gFalse.players.get(fTurn).isEliminated, true);
  assert.strictEqual(gFalse.status, "GAME_OVER");
  assert.strictEqual(gFalse.winnerId, fOpp);
  gFalse.stopTimer();
});

// ============================================================================
// PART 1 + 2 + 3: FULL SOCKET.IO + ROOM MANAGER + REST API INTEGRATION TEST
// ============================================================================

test("Integration: REST room creation, Host UPDATE_ROOM_SETTINGS, CLOSED_JOKER socket masking & unlock, and LEAST_COUNT socket gameplay", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/rooms", roomsRouter);

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: "*" } });
  const rm = new RoomManager(io, {
    tossDurationMs: 0,
    roundEndAutoAdvanceMs: 60000,
  });

  // Authenticate sockets via real JWT
  const jwt = require("jsonwebtoken");
  const { config } = require("../dist/config");
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Missing token"));
    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      socket.data.user = decoded;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });
  io.on("connection", (socket) => rm.handleConnection(socket));

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now().toString(36);
  const u1 = await prisma.user.create({
    data: { username: `ModeHost_${suffix}`, isGuest: true },
  });
  const u2 = await prisma.user.create({
    data: { username: `ModeGuest_${suffix}`, isGuest: true },
  });
  const t1 = generateToken({ userId: u1.id, username: u1.username, isGuest: true });
  const t2 = generateToken({ userId: u2.id, username: u2.username, isGuest: true });

  const s1 = ioClient(baseUrl, { auth: { token: t1 }, transports: ["websocket"] });
  const s2 = ioClient(baseUrl, { auth: { token: t2 }, transports: ["websocket"] });

  try {
    await Promise.all([
      waitForEvent(s1, "connect"),
      waitForEvent(s2, "connect"),
    ]);

    // 1) Create room via REST API with CLOSED_JOKER mode
    const createRes = await fetch(`${baseUrl}/api/rooms/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${t1}`,
      },
      body: JSON.stringify({
        roomName: "Closed Joker Test Room",
        maxPlayers: 4,
        targetPoints: 101,
        gameMode: "CLOSED_JOKER",
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const created = await createRes.json();
    assert.strictEqual(created.room.gameMode, "CLOSED_JOKER");
    const roomCode = created.room.roomCode;

    // GET room returns gameMode
    const getRes = await fetch(`${baseUrl}/api/rooms/${roomCode}`);
    assert.strictEqual(getRes.status, 200);
    const fetched = await getRes.json();
    assert.strictEqual(fetched.room.gameMode, "CLOSED_JOKER");

    // Both players join room
    const join1Done = waitForEvent(s1, "ROOM_PLAYERS_UPDATE", (d) => d.players.length === 1);
    s1.emit("JOIN_ROOM", { roomCode });
    await join1Done;

    const join2Done = waitForEvent(s1, "ROOM_PLAYERS_UPDATE", (d) => d.players.length === 2);
    s2.emit("JOIN_ROOM", { roomCode });
    await join2Done;

    // 2) Host tests UPDATE_ROOM_SETTINGS -> switches to LEAST_COUNT then back to CLOSED_JOKER
    const settingsP2 = waitForEvent(
      s2,
      "ROOM_SETTINGS_UPDATE",
      (d) => d.gameMode === "LEAST_COUNT" && d.targetPoints === 201
    );
    s1.emit("UPDATE_ROOM_SETTINGS", { gameMode: "LEAST_COUNT", targetPoints: 201 });
    const settingsEvt = await settingsP2;
    assert.strictEqual(settingsEvt.gameMode, "LEAST_COUNT");
    assert.strictEqual(settingsEvt.targetPoints, 201);

    // Non-host attempt to change settings MUST emit ERROR
    const errNonHost = waitForEvent(s2, "ERROR");
    s2.emit("UPDATE_ROOM_SETTINGS", { gameMode: "POOL_RUMMY" });
    const errPayload = await errNonHost;
    assert.match(errPayload.message, /Only the room host/i);

    // Switch back to CLOSED_JOKER 101 and start game
    const settingsBack = waitForEvent(
      s2,
      "ROOM_SETTINGS_UPDATE",
      (d) => d.gameMode === "CLOSED_JOKER" && d.targetPoints === 101
    );
    s1.emit("UPDATE_ROOM_SETTINGS", { gameMode: "CLOSED_JOKER", targetPoints: 101 });
    await settingsBack;

    // Verify SEND_ROOM_INVITE includes active gameMode on ROOM_INVITE_RECEIVED
    const u3 = await prisma.user.create({
      data: { username: `ModeInvitee_${suffix}`, isGuest: true },
    });
    const friendship = await prisma.friendship.create({
      data: { requesterId: u1.id, addresseeId: u3.id, status: "ACCEPTED" },
    });
    const t3 = generateToken({ userId: u3.id, username: u3.username, isGuest: true });
    const s3 = ioClient(baseUrl, { auth: { token: t3 }, transports: ["websocket"] });
    try {
      await waitForEvent(s3, "connect");
      const inviteReceivedP = waitForEvent(s3, "ROOM_INVITE_RECEIVED");
      s1.emit("SEND_ROOM_INVITE", { targetUserId: u3.id, roomCode });
      const inviteReceived = await inviteReceivedP;
      assert.strictEqual(inviteReceived.roomCode, roomCode);
      assert.strictEqual(inviteReceived.gameMode, "CLOSED_JOKER");
      assert.strictEqual(inviteReceived.targetPoints, 101);
    } finally {
      s3.disconnect();
      await prisma.friendship.delete({ where: { id: friendship.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: u3.id } }).catch(() => {});
    }

    // Guest marks ready
    const readyDone = waitForEvent(
      s1,
      "ROOM_PLAYERS_UPDATE",
      (d) => d.players.every((p) => p.isReady)
    );
    s2.emit("TOGGLE_READY");
    await readyDone;

    // Start CLOSED_JOKER game with a deterministic no-Pure-Sequence deal (all rank-9 cards)
    // so both players are guaranteed locked at PLAYING — the auto-verify at deal stays silent.
    const { Deck } = require("../dist/engine/Deck");
    const originalDeal = Deck.prototype.deal;
    Deck.prototype.deal = function (numPlayers, cardsPerPlayer) {
      const suits = ["CLUBS", "DIAMONDS", "HEARTS", "SPADES"];
      const hands = [];
      for (let i = 0; i < numPlayers; i++) {
        const hand = [];
        for (let j = 0; j < cardsPerPlayer; j++) {
          hand.push(mkCard(suits[j % 4], "9", { id: `DEALSTUB_${i}_${j}` }));
        }
        hands.push(hand);
      }
      return { hands };
    };

    let cjState1, cjState2;
    try {
      const cjState1P = waitForEvent(s1, "GAME_STATE_UPDATE", (st) => st.status === "PLAYING");
      const cjState2P = waitForEvent(s2, "GAME_STATE_UPDATE", (st) => st.status === "PLAYING");
      s1.emit("START_GAME");
      [cjState1, cjState2] = await Promise.all([cjState1P, cjState2P]);
    } finally {
      Deck.prototype.deal = originalDeal;
    }
    assert.strictEqual(cjState1.gameMode, "CLOSED_JOKER");
    assert.strictEqual(cjState1.wildJoker, null);
    assert.strictEqual(cjState1.wildJokerHidden, true);
    assert.strictEqual(cjState2.wildJoker, null);
    assert.strictEqual(cjState2.wildJokerHidden, true);
    assert.strictEqual(
      cjState1.players.every((p) => p.jokerUnlocked === false),
      true,
      "No Pure Sequence on deal => nobody unlocked"
    );

    // Inject a Pure Sequence into the ACTIVE player's hand, draw a 14th card (still locked),
    // then discard down to 13 -> server auto-verifies -> that player's joker unlocks.
    const activeCjGame = rm.getActiveGame(roomCode);
    const activeId = activeCjGame.getCurrentTurnPlayerId();
    const activeSock = activeId === u1.id ? s1 : s2;
    const otherSock = activeId === u1.id ? s2 : s1;
    const pObj = activeCjGame.players.get(activeId);
    pObj.hand[0] = mkCard("SPADES", "2", { id: "S_PURE_2S" });
    pObj.hand[1] = mkCard("SPADES", "3", { id: "S_PURE_3S" });
    pObj.hand[2] = mkCard("SPADES", "4", { id: "S_PURE_4S" });

    const drawn14P = waitForEvent(activeSock, "GAME_STATE_UPDATE", (st) => st.status === "PLAYING" && st.players.find((p) => p.id === activeId).cardCount === 14);
    activeSock.emit("DRAW_CARD", { source: "CLOSED" });
    const drawn14 = await drawn14P;
    assert.strictEqual(
      drawn14.players.find((p) => p.id === activeId).jokerUnlocked,
      false,
      "Holding 14 cards must NOT unlock the joker"
    );
    assert.strictEqual(drawn14.wildJokerHidden, true);

    const discardTarget = pObj.hand.find(
      (c) => !["S_PURE_2S", "S_PURE_3S", "S_PURE_4S"].includes(c.id)
    );
    // Wait specifically for the DISCARD broadcast (lastAction.type === "DISCARD") — it is emitted
    // after the server-side auto-verify runs, so both masked views include any unlock.
    const s1DiscardP = waitForEvent(s1, "GAME_STATE_UPDATE", (st) => st.lastAction?.type === "DISCARD");
    const s2DiscardP = waitForEvent(s2, "GAME_STATE_UPDATE", (st) => st.lastAction?.type === "DISCARD");
    activeSock.emit("DISCARD_CARD", { cardId: discardTarget.id });
    const [s1After, s2After] = await Promise.all([s1DiscardP, s2DiscardP]);
    const activeAfter = activeId === u1.id ? s1After : s2After;
    const otherAfter = activeId === u1.id ? s2After : s1After;
    assert.strictEqual(activeAfter.wildJokerHidden, false);
    assert.ok(activeAfter.wildJoker !== null, "Auto-verified player receives revealed wildJoker");
    assert.strictEqual(otherAfter.wildJoker, null, "Locked opponent STILL receives wildJoker: null");
    assert.strictEqual(
      activeAfter.players.find((p) => p.id === activeId).jokerUnlocked,
      true
    );
    assert.strictEqual(
      otherAfter.players.find((p) => p.id === activeId).jokerUnlocked,
      true,
      "Opponent sees the unlocked player's jokerUnlocked flag (red dot)"
    );
    assert.strictEqual(
      activeAfter.players.find((p) => p.id !== activeId).jokerUnlocked,
      false
    );
    assert.strictEqual(activeAfter.jokerRevealedToAll, false);

    // 3) Create a second room for LEAST_COUNT end-to-end socket gameplay!
    const lcCreateRes = await fetch(`${baseUrl}/api/rooms/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${t1}`,
      },
      body: JSON.stringify({
        roomName: "Least Count Live Room",
        maxPlayers: 4,
        targetPoints: 101,
        gameMode: "LEAST_COUNT",
      }),
    });
    const lcCreated = await lcCreateRes.json();
    const lcCode = lcCreated.room.roomCode;
    assert.strictEqual(lcCreated.room.gameMode, "LEAST_COUNT");

    s1.emit("LEAVE_ROOM");
    s2.emit("LEAVE_ROOM");
    await new Promise((r) => setTimeout(r, 80));

    const lcJoin1 = waitForEvent(s1, "ROOM_PLAYERS_UPDATE", (d) => d.players.length === 1);
    s1.emit("JOIN_ROOM", { roomCode: lcCode });
    await lcJoin1;

    const lcJoin2 = waitForEvent(s1, "ROOM_PLAYERS_UPDATE", (d) => d.players.length === 2);
    s2.emit("JOIN_ROOM", { roomCode: lcCode });
    await lcJoin2;

    const lcReady = waitForEvent(s1, "ROOM_PLAYERS_UPDATE", (d) => d.players.every((p) => p.isReady));
    s2.emit("TOGGLE_READY");
    await lcReady;

    const lcStartP = waitForEvent(s1, "GAME_STATE_UPDATE", (st) => st.status === "PLAYING");
    s1.emit("START_GAME");
    const lcStartState = await lcStartP;
    assert.strictEqual(lcStartState.gameMode, "LEAST_COUNT");
    assert.strictEqual(lcStartState.turnPhase, "DISCARD");
    assert.strictEqual(lcStartState.players[0].cardCount, 7);

    // Play a non-matching discard via DISCARD_CARDS -> enters MUST_DRAW -> draw CLOSED -> opponent calls SHOW!
    const lcGame = rm.getActiveGame(lcCode);
    const activeTurnId = lcStartState.currentTurnPlayerId;
    const lcActiveSock = activeTurnId === u1.id ? s1 : s2;
    const lcOtherSock = activeTurnId === u1.id ? s2 : s1;
    const activeHand = lcGame.players.get(activeTurnId).hand;
    const nonMatching = activeHand.find((c) => c.rank !== lcStartState.topDiscardCard.rank);
    assert.ok(nonMatching);

    const mustDrawP = waitForEvent(lcActiveSock, "GAME_STATE_UPDATE", (st) => st.turnPhase === "MUST_DRAW");
    lcActiveSock.emit("DISCARD_CARDS", { cardIds: [nonMatching.id] });
    const mustDrawSt = await mustDrawP;
    assert.strictEqual(mustDrawSt.turnPhase, "MUST_DRAW");
    assert.ok(mustDrawSt.previousOpenCard !== null);

    const afterDrawP = waitForEvent(
      lcOtherSock,
      "GAME_STATE_UPDATE",
      (st) => st.turnPhase === "DISCARD" && st.currentTurnPlayerId !== activeTurnId
    );
    lcActiveSock.emit("DRAW_CARD", { source: "CLOSED" });
    await afterDrawP;

    // Attempting CALL_SHOW with score > 5 MUST emit ERROR
    const otherPlayerId = activeTurnId === u1.id ? u2.id : u1.id;
    lcGame.players.get(otherPlayerId).hand = [
      mkCard("SPADES", "10", { id: "LC_HIGH_10S" }),
    ];
    const showErrP = waitForEvent(lcOtherSock, "ERROR");
    lcOtherSock.emit("CALL_SHOW");
    const showErr = await showErrP;
    assert.match(
      showErr.message,
      /You can only press Show when your score is 5 points or less\./
    );

    // Reducing score to <= 5 allows CALL_SHOW to resolve cleanly
    lcGame.players.get(otherPlayerId).hand = [
      mkCard("SPADES", "A", { id: "LC_LOW_AS" }),
      mkCard("HEARTS", "2", { id: "LC_LOW_2H" }),
    ];
    const showEndP = waitForEvent(
      s1,
      "GAME_STATE_UPDATE",
      (st) => st.status === "ROUND_END" || st.status === "GAME_OVER"
    );
    lcOtherSock.emit("CALL_SHOW");
    const showEndState = await showEndP;
    assert.ok(showEndState.leastCountShowResult);
    assert.ok(["VALID", "TIED", "FALSE"].includes(showEndState.leastCountShowResult.outcome));
  } finally {
    s1.disconnect();
    s2.disconnect();
    rm.dispose();
    await new Promise((resolve) => io.close(resolve));
    await new Promise((resolve) => server.close(resolve));
    await prisma.user.delete({ where: { id: u1.id } }).catch(() => {});
    await prisma.user.delete({ where: { id: u2.id } }).catch(() => {});
  }
});
