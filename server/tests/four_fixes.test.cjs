/**
 * Regression Tests for the 4 Production Gameplay Fixes:
 *
 * 1. Declaration scoring on declare-window timeout: a player whose arrangement
 *    was synced via SYNC_MELDS before the SHOW timer expires must be scored on
 *    their ACTUAL synced deadwood (e.g. 15 pts), NOT a flat 80. 80 is only
 *    applied by the Evaluator when deadwood genuinely totals >= 80.
 * 2. Least Count multi-card discard ONLY for Open-Card rank matches; a
 *    non-matching multi-card discard throws the exact rule error.
 * 3. Deck scaling: 2 players -> 1 deck (53 cards), 3-4 players -> 2 decks
 *    (106 cards), 5-6 players -> 3 decks (159 cards); when the closed deck
 *    runs dry, the discard pile is reshuffled into it and onDeckReshuffled
 *    fires.
 * 4. Match start priority toss: PRIORITY_TOSS_RESULT carries the FCFS order,
 *    distinct toss draws and the resulting priority order, and players are
 *    re-seated to match it.
 */
const assert = require("node:assert");
const test = require("node:test");
const { Game } = require("../dist/engine/Game");
const { LeastCountGame } = require("../dist/engine/LeastCountGame");

process.env.TOSS_DURATION_MS = "0";

function makeCard(id, suit, rank, isWildJoker = false, isPrintedJoker = false) {
  return { id, suit, rank, isWildJoker, isPrintedJoker };
}

test("FIX 1: SHOW-window timeout auto-scores the synced arrangement (15 pts), NOT a flat 80", async () => {
  const states = [];
  const game = new Game("game-show-sync", "room-1", "SYNC01", {
    roundCount: 1,
    showTimeLimitSeconds: 1,
    onStateUpdate: (s) => states.push(s),
  });
  game.addPlayer("p1", "Alice", "", 1);
  game.addPlayer("p2", "Bob", "", 2);
  game.setPlayerReady("p1", true);
  game.setPlayerReady("p2", true);
  game.startRound();

  game.drawCard("p1", "CLOSED");

  const p1Pure = [
    makeCard("H4_1", "HEARTS", "4"),
    makeCard("H5_1", "HEARTS", "5"),
    makeCard("H6_1", "HEARTS", "6"),
  ];
  const p1Pure2 = [
    makeCard("S8_1", "SPADES", "8"),
    makeCard("S9_1", "SPADES", "9"),
    makeCard("S10_1", "SPADES", "10"),
    makeCard("SJ_1", "SPADES", "J"),
  ];
  const p1Set1 = [
    makeCard("DK_1", "DIAMONDS", "K"),
    makeCard("CK_1", "CLUBS", "K"),
    makeCard("SK_1", "SPADES", "K"),
  ];
  const p1Set2 = [
    makeCard("H3_1", "HEARTS", "3"),
    makeCard("D3_1", "DIAMONDS", "3"),
    makeCard("C3_1", "CLUBS", "3"),
  ];
  const p1Discard = makeCard("C9_1", "CLUBS", "9");
  game.getPlayer("p1").hand = [...p1Pure, ...p1Pure2, ...p1Set1, ...p1Set2, p1Discard];

  // p2: valid pure sequence + impure sequence + set + 4 deadwood (2+3+4+6 = 15).
  // p2 arranges locally and SYNCS the arrangement (the exact SYNC_MELDS path the
  // client uses when the Show window opens / is rearranged), but never clicks
  // Submit before the 1-second timer expires.
  const p2Pure = [
    makeCard("D4_2", "DIAMONDS", "4"),
    makeCard("D5_2", "DIAMONDS", "5"),
    makeCard("D6_2", "DIAMONDS", "6"),
  ];
  const p2Impure = [
    makeCard("C7_2", "CLUBS", "7"),
    makeCard("C8_2", "CLUBS", "8"),
    makeCard("PJ_2", "JOKER", "PRINTED_JOKER", false, true),
  ];
  const p2Set = [
    makeCard("HQ_2", "HEARTS", "Q"),
    makeCard("SQ_2", "SPADES", "Q"),
    makeCard("DQ_2", "DIAMONDS", "Q"),
  ];
  const p2Deadwood = [
    makeCard("C2_2", "CLUBS", "2"),
    makeCard("H3_2", "HEARTS", "3"),
    makeCard("S4_2", "SPADES", "4"),
    makeCard("S6_2", "SPADES", "6"),
  ];
  game.getPlayer("p2").hand = [...p2Pure, ...p2Impure, ...p2Set, ...p2Deadwood];

  game.declare("p1", [p1Pure, p1Pure2, p1Set1, p1Set2], p1Discard.id);
  assert.strictEqual(game.status, "SHOW");

  // Sync the arrangement — exactly what the client emits on window open/rearrange.
  const syncRes = game.syncMelds("p2", [p2Pure, p2Impure, p2Set, p2Deadwood]);
  assert.strictEqual(syncRes.synced, true, "syncMelds must accept the arrangement during SHOW");

  // Do NOT submit. Let the Show timer expire.
  await new Promise((r) => setTimeout(r, 1400));

  assert.strictEqual(game.status, "GAME_OVER", "Single-round game must finalize on Show timeout");
  const finalState = states[states.length - 1];
  assert.strictEqual(
    finalState.roundScores["p2"].points,
    15,
    `Synced-but-unsubmitted opponent must be auto-scored at 15, got ${finalState.roundScores["p2"].points}`
  );
  assert.notStrictEqual(finalState.roundScores["p2"].points, 80, "Timeout must NOT flat-cap at 80");
  game.stopTimer();
});

function buildLeastCountGame(roomCode) {
  const game = new LeastCountGame(roomCode, `r_${roomCode}`, roomCode.slice(0, 6).toUpperCase(), {
    targetPoints: 101,
    tossDurationMs: 0,
    turnTimeLimitSeconds: 30,
  });
  game.addPlayer("p1", "Alice", "", 1);
  game.addPlayer("p2", "Bob", "", 2);
  game.setPlayerReady("p1", true);
  game.setPlayerReady("p2", true);
  game.startRound();
  return game;
}

const LC_HAND = () => [
  makeCard("H7", "HEARTS", "7"),
  makeCard("S7", "SPADES", "7"),
  makeCard("C3", "CLUBS", "3"),
  makeCard("D9", "DIAMONDS", "9"),
  makeCard("HJ", "HEARTS", "J"),
  makeCard("S4", "SPADES", "4"),
  makeCard("C8", "CLUBS", "8"),
];

test("FIX 2a: Least Count multi-card discard matching the Open Card rank is allowed, no draw required", () => {
  const game = buildLeastCountGame("lc_match");
  const currentId = game.getCurrentTurnPlayerId();
  game.discardPile = [makeCard("OPEN_7", "HEARTS", "7")];
  game.getPlayer(currentId).hand = LC_HAND();

  const res = game.discardCards(currentId, ["H7", "S7"]);
  assert.strictEqual(res.discardedCards.length, 2, "Both 7s must be discarded");
  assert.strictEqual(res.matchedOpenCard, true, "Discard must be recognised as an Open-Card match");
  assert.notStrictEqual(game.getPublicState().turnPhase, "MUST_DRAW", "Matching Open Card -> no draw required");
  game.stopTimer();
});

test("FIX 2b: Least Count multi-card discard NOT matching the Open Card throws the exact rule error", () => {
  const game = buildLeastCountGame("lc_nonmatch");
  const currentId = game.getCurrentTurnPlayerId();
  game.discardPile = [makeCard("OPEN_K", "HEARTS", "K")];
  game.getPlayer(currentId).hand = LC_HAND();

  assert.throws(
    () => game.discardCards(currentId, ["H7", "S7"]),
    (err) => err.message === "You can only discard 1 card when it does not match the Open Card.",
    "Non-matching multi-discard must throw the exact rule error"
  );
  game.stopTimer();
});

test("FIX 2c: Least Count single non-matching discard succeeds and enters MUST_DRAW", () => {
  const game = buildLeastCountGame("lc_single");
  const currentId = game.getCurrentTurnPlayerId();
  game.discardPile = [makeCard("OPEN_K", "HEARTS", "K")];
  game.getPlayer(currentId).hand = LC_HAND();

  const res = game.discardCards(currentId, ["H7"]);
  assert.strictEqual(res.discardedCards.length, 1);
  assert.strictEqual(res.matchedOpenCard, false);
  assert.strictEqual(game.getPublicState().turnPhase, "MUST_DRAW", "Non-matching discard forces a draw");
  game.stopTimer();
});

for (const [playerCount, expectedDecks, expectedClosed] of [
  [2, 1, 53 - 2 * 13 - 2],
  [3, 2, 106 - 3 * 13 - 2],
  [4, 2, 106 - 4 * 13 - 2],
  [5, 3, 159 - 5 * 13 - 2],
  [6, 3, 159 - 6 * 13 - 2],
]) {
  test(`FIX 3: ${playerCount} players -> ${expectedDecks} deck(s), ${expectedClosed} closed cards after deal`, () => {
    const game = new Game(`game-decks-${playerCount}`, `room-${playerCount}`, `DCK${playerCount}`, {
      roundCount: 1,
      tossDurationMs: 0,
    });
    for (let i = 1; i <= playerCount; i++) {
      game.addPlayer(`p${i}`, `Player${i}`, "", i);
      game.setPlayerReady(`p${i}`, true);
    }
    game.startRound();
    const st = game.getPublicState();
    assert.strictEqual(st.deckCount, expectedDecks, `deckCount=${st.deckCount}`);
    assert.strictEqual(st.closedDeckCount, expectedClosed, `closedDeckCount=${st.closedDeckCount}`);
    game.stopTimer();
  });
}

test("FIX 3: closed deck exhausted -> discard pile reshuffled into deck, onDeckReshuffled fires", () => {
  let reshuffledCount = 0;
  const game = new Game("game-reshuffle", "room-r", "RESHUF", {
    roundCount: 1,
    tossDurationMs: 0,
    onDeckReshuffled: () => {
      reshuffledCount += 1;
    },
  });
  game.addPlayer("p1", "Alice", "", 1);
  game.addPlayer("p2", "Bob", "", 2);
  game.setPlayerReady("p1", true);
  game.setPlayerReady("p2", true);
  game.startRound();

  // Seed extra discards so the pile is worth reshuffling (top card is kept)
  game.discardPile.push(
    makeCard("X1", "CLUBS", "2"),
    makeCard("X2", "DIAMONDS", "3"),
    makeCard("X3", "SPADES", "4")
  );

  // Empty the closed deck entirely
  game.deck["cards"] = [];
  assert.strictEqual(game.deck.count, 0, "Deck must be empty before the draw");

  const currentId = game.getCurrentTurnPlayerId();
  const drawRes = game.drawCard(currentId, "CLOSED");
  assert.strictEqual(reshuffledCount, 1, `onDeckReshuffled must fire exactly once, got ${reshuffledCount}`);
  assert.ok(drawRes && drawRes.publicState, "Draw must succeed after the exhaustion reshuffle");
  assert.strictEqual(game.discardPile.length, 1, "Top discard card must be preserved across the reshuffle");
  game.stopTimer();
});

test("FIX 4: PRIORITY_TOSS_RESULT carries FCFS order, distinct draws, descending priority; seats rearranged", () => {
  let tossResult = null;
  const game = new Game("game-priority-toss", "room-t", "PTOSS", {
    roundCount: 1,
    tossDurationMs: 0,
    onPriorityTossResult: (result) => {
      tossResult = result;
    },
  });
  game.addPlayer("p1", "Alice", "", 1);
  game.addPlayer("p2", "Bob", "", 2);
  game.addPlayer("p3", "Charlie", "", 3);
  game.setPlayerReady("p1", true);
  game.setPlayerReady("p2", true);
  game.setPlayerReady("p3", true);
  game.startToss();

  assert.ok(tossResult, "PRIORITY_TOSS_RESULT payload must be emitted");

  // FCFS order = join order, captured before the rearrange
  assert.deepStrictEqual(tossResult.fcfsOrder.map((p) => p.userId), ["p1", "p2", "p3"]);
  assert.deepStrictEqual(tossResult.fcfsOrder.map((p) => p.seatNumber), [1, 2, 3]);

  // Toss draws: 1 distinct non-joker card each, rankValue in 2..14
  const keys = tossResult.tossDraws.map((d) => `${d.card.suit}:${d.card.rank}`);
  assert.strictEqual(new Set(keys).size, keys.length, "Toss draws must be distinct cards");
  assert.ok(tossResult.tossDraws.every((d) => !d.card.isPrintedJoker), "No Printed Joker may be drawn for the toss");
  assert.ok(
    tossResult.tossDraws.every((d) => typeof d.rankValue === "number" && d.rankValue >= 2 && d.rankValue <= 14),
    "Every toss draw carries a rankValue in 2..14"
  );

  // Priority order: seats 1..N, strictly descending by full toss-card priority
  assert.deepStrictEqual(tossResult.priorityOrder.map((p) => p.seatNumber), [1, 2, 3]);
  const ordered = tossResult.priorityOrder.map((p) => {
    const draw = tossResult.tossDraws.find((d) => d.userId === p.userId);
    assert.ok(draw, `priorityOrder player ${p.userId} must have a matching toss draw`);
    return draw.card;
  });
  for (let i = 0; i < ordered.length - 1; i++) {
    assert.ok(
      Game.getTossCardPriority(ordered[i]) > Game.getTossCardPriority(ordered[i + 1]),
      `Priority ${i + 1} must strictly outrank priority ${i + 2}`
    );
  }

  // Public state must reflect the rearranged seats
  const st = game.getPublicState();
  assert.deepStrictEqual(
    st.players.map((p) => p.id),
    tossResult.priorityOrder.map((p) => p.userId),
    "Public players must be re-seated in priority order"
  );
  assert.deepStrictEqual(st.players.map((p) => p.seatNumber), [1, 2, 3]);
  game.stopTimer();
});
