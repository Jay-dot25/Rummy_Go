// ============================================================================
// P0 (PostgreSQL Adapter) & P1 (Match History, Analytics & Leaderboards) Tests
// Covers:
//   1. PostgreSQL `?` -> `$1, $2...` placeholder conversion & driver detection
//   2. Automatic `matches` & `match_participants` persistence on GAME_OVER
//      (including dropsCount tracking) via real RoomManager + Socket.IO
//   3. GET /api/health database driver field
//   4. GET /api/stats/me overall KPIs, per-mode breakdown, bestLeastCountScore,
//      totalDrops, totalFalseShows, and last-20 recentMatches
//   5. GET /api/leaderboard global vs friends scope, auth gating, mode filters,
//      and ranking order (wins DESC, winRate DESC, avgScore ASC, min 1 match)
// ============================================================================

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const { Server: SocketIOServer } = require("socket.io");
const { io: ClientIO } = require("socket.io-client");

const tempDbDir = fs.mkdtempSync(path.join(os.tmpdir(), "rummygo-stats-test-"));
const tempDbPath = path.join(tempDbDir, "stats_leaderboard.db");
process.env.DATABASE_URL = tempDbPath;
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-stats-jwt-secret";
process.env.TOSS_DURATION_MS = "0";

const { config } = require("../dist/config");
const {
  prisma,
  convertPlaceholdersToPostgres,
  getDatabaseDriver,
  isPostgresUrl,
  isNeonUrl,
  isPooledNeonUrl,
  shouldRequirePostgresSsl,
  resolveMigrationConnectionString,
} = require("../dist/db/prisma");
const { statsRouter, leaderboardRouter } = require("../dist/routes/stats");
const { RoomManager } = require("../dist/socket/roomManager");
const { socketAuthMiddleware } = require("../dist/socket/authMiddleware");

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      userId: user.id,
      username: user.username,
      isGuest: Boolean(user.isGuest),
    },
    config.jwtSecret,
    { expiresIn: "2h" }
  );
}

function connectSocket(port, token, openSockets) {
  return new Promise((resolve, reject) => {
    const socket = ClientIO(`http://127.0.0.1:${port}`, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    const events = {};
    socket.onAny((eventName, payload) => {
      if (!events[eventName]) events[eventName] = [];
      events[eventName].push(payload);
    });
    socket.on("connect", () => {
      openSockets.push(socket);
      resolve({ socket, events });
    });
    socket.on("connect_error", reject);
  });
}

function waitForCondition(predicate, timeoutMs = 4000, label = "condition") {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      try {
        const res = predicate();
        if (res) {
          clearInterval(timer);
          resolve(res);
          return;
        }
      } catch (err) {
        clearInterval(timer);
        reject(err);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Timed out waiting for ${label}`));
      }
    }, 20);
  });
}

async function httpJson(port, urlPath, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, { headers });
  const body = await res.json();
  return { status: res.status, body };
}

test("1. PostgreSQL placeholder conversion (? -> $1, $2...) and driver auto-detection", () => {
  // Basic sequential conversion
  assert.equal(
    convertPlaceholdersToPostgres(
      "SELECT * FROM users WHERE id = ? AND username = ?"
    ),
    "SELECT * FROM users WHERE id = $1 AND username = $2"
  );

  // INSERT / IN clause with many parameters
  assert.equal(
    convertPlaceholdersToPostgres(
      "INSERT INTO match_participants (id, match_id, user_id, placement) VALUES (?, ?, ?, ?)"
    ),
    "INSERT INTO match_participants (id, match_id, user_id, placement) VALUES ($1, $2, $3, $4)"
  );

  // Must NOT rewrite `?` inside single-quoted literals or escaped '' quotes or double-quoted identifiers
  assert.equal(
    convertPlaceholdersToPostgres(
      `SELECT "col?" FROM matches WHERE note = 'what?''s next?' AND room_code = ? AND target_points = ?`
    ),
    `SELECT "col?" FROM matches WHERE note = 'what?''s next?' AND room_code = $1 AND target_points = $2`
  );

  // Driver URL detection
  assert.equal(isPostgresUrl("postgres://user:pass@host:5432/rummy"), true);
  assert.equal(
    isPostgresUrl("postgresql://user:pass@db.render.com:5432/rummy?sslmode=require"),
    true
  );
  assert.equal(isPostgresUrl("POSTGRESQL://localhost/test"), true);
  assert.equal(isPostgresUrl("./prisma/dev.db"), false);
  assert.equal(isPostgresUrl("file:./dev.db"), false);
  assert.equal(isPostgresUrl(undefined), false);

  // Current test environment uses local SQLite fallback
  assert.equal(getDatabaseDriver(), "sqlite");

  // Neon pooled vs direct/unpooled connection routing & SSL enforcement
  const neonPooled =
    "postgresql://neondb_owner:secret@ep-cool-darkness-12345-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const neonDirect =
    "postgresql://neondb_owner:secret@ep-cool-darkness-12345.us-east-2.aws.neon.tech/neondb?sslmode=require";
  assert.equal(isNeonUrl(neonPooled), true);
  assert.equal(isNeonUrl(neonDirect), true);
  assert.equal(isNeonUrl("postgresql://user:pass@localhost:5432/rummy"), false);
  assert.equal(isPooledNeonUrl(neonPooled), true);
  assert.equal(isPooledNeonUrl(neonDirect), false);

  // SSL enforced for Neon hosts even in development, unless explicitly disabled
  assert.equal(
    shouldRequirePostgresSsl(
      "postgresql://user:pass@ep-demo.us-east-2.aws.neon.tech/neondb",
      "development"
    ),
    true
  );
  assert.equal(
    shouldRequirePostgresSsl(
      "postgresql://user:pass@localhost:5432/rummy?sslmode=disable",
      "production"
    ),
    false
  );

  // DDL migrations must prefer DATABASE_URL_UNPOOLED over pooled DATABASE_URL
  assert.equal(
    resolveMigrationConnectionString(neonPooled, neonDirect),
    neonDirect
  );
  assert.equal(
    resolveMigrationConnectionString(neonPooled, undefined),
    neonPooled
  );
});

test("2. Automatic GAME_OVER match persistence, /api/health, /api/stats/me, and /api/leaderboard", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/stats", statsRouter);
  app.use("/api/leaderboard", leaderboardRouter);
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "RummyGo Server",
      database: getDatabaseDriver(),
    });
  });

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: "*" },
  });
  io.use(socketAuthMiddleware);
  const roomManager = new RoomManager(io, {
    tossDurationMs: 0,
    roundEndAutoAdvanceMs: 0,
  });
  io.on("connection", (socket) => {
    roomManager.handleConnection(socket);
  });

  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const port = httpServer.address().port;
  const openSockets = [];

  try {
    // 2a. Health check exposes database driver
    const health = await httpJson(port, "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.database, "sqlite");

    // 2b. Create users Alice, Bob, Charlie, Dave, and IdleUser (0 matches)
    const alice = await prisma.user.create({
      data: { username: "AliceAce", isGuest: false, email: "alice@test.dev" },
    });
    const bob = await prisma.user.create({
      data: { username: "BobBlitz", isGuest: false, email: "bob@test.dev" },
    });
    const charlie = await prisma.user.create({
      data: { username: "CharlieKing", isGuest: false, email: "charlie@test.dev" },
    });
    const dave = await prisma.user.create({
      data: { username: "DaveDeck", isGuest: false, email: "dave@test.dev" },
    });
    await prisma.user.create({
      data: { username: "ZeroMatchUser", isGuest: true },
    });

    // Make Alice & Bob ACCEPTED friends (Charlie & Dave are NOT friends with Alice)
    await prisma.friendship.create({
      data: {
        requesterId: alice.id,
        addresseeId: bob.id,
        status: "ACCEPTED",
      },
    });

    const aliceToken = signToken(alice);
    const bobToken = signToken(bob);

    // 2c. Run a real 2-player Socket.IO Pool 101 match to GAME_OVER via drops
    const roomCode = "STAT01";
    await prisma.room.create({
      data: {
        roomCode,
        roomName: "Analytics Arena",
        hostId: alice.id,
        maxPlayers: 2,
        targetPoints: 101,
        gameMode: "POOL_RUMMY",
        status: "WAITING",
      },
    });

    const aliceConn = await connectSocket(port, aliceToken, openSockets);
    const bobConn = await connectSocket(port, bobToken, openSockets);

    aliceConn.socket.emit("JOIN_ROOM", { roomCode });
    bobConn.socket.emit("JOIN_ROOM", { roomCode });

    await waitForCondition(
      () => {
        const list = aliceConn.events.ROOM_PLAYERS_UPDATE || [];
        return list.find((u) => Array.isArray(u?.players) && u.players.length === 2);
      },
      3000,
      "both players joined room"
    );

    bobConn.socket.emit("TOGGLE_READY");
    await waitForCondition(
      () => {
        const list = aliceConn.events.ROOM_PLAYERS_UPDATE || [];
        const latest = list[list.length - 1];
        return (
          Array.isArray(latest?.players) &&
          latest.players.length === 2 &&
          latest.players.every((p) => p.isReady)
        );
      },
      2000,
      "both players ready"
    );

    aliceConn.socket.emit("START_GAME");

    // Drive rounds until GAME_OVER: whenever it's Bob's turn he drops (+20 pts),
    // whenever it's Alice's turn she draws from closed deck & discards her last card.
    // In 2-player Pool 101, 6 drops * 20 = 120 >= 101 triggers GAME_OVER!
    let reachedGameOver = false;
    let lastHandledKey = "";

    const getLatestState = (conn) => {
      const updates = conn.events.GAME_STATE_UPDATE || [];
      return updates[updates.length - 1] || null;
    };

    const getLatestHand = (conn) => {
      const hands = conn.events.PRIVATE_HAND_UPDATE || [];
      return hands[hands.length - 1]?.cards || [];
    };

    const deadline = Date.now() + 12000;
    while (!reachedGameOver && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 35));
      const state = getLatestState(aliceConn);
      if (!state) continue;

      if (state.status === "GAME_OVER") {
        reachedGameOver = true;
        break;
      }

      if (state.status === "ROUND_END") {
        const roundEndKey = `NEXT:${state.roundNumber}`;
        if (lastHandledKey !== roundEndKey) {
          lastHandledKey = roundEndKey;
          aliceConn.socket.emit("NEXT_ROUND");
        }
        continue;
      }

      if (state.status !== "PLAYING") continue;

      const stepKey = `${state.roundNumber}:${state.currentTurnPlayerId}:${state.turnPhase}:${state.discardPileTop?.id || "none"}:${(aliceConn.events.GAME_STATE_UPDATE || []).length}`;
      if (lastHandledKey === stepKey) continue;

      if (state.currentTurnPlayerId === bob.id && state.turnPhase === "DRAW") {
        lastHandledKey = stepKey;
        bobConn.socket.emit("DROP");
      } else if (state.currentTurnPlayerId === alice.id) {
        if (state.turnPhase === "DRAW") {
          lastHandledKey = stepKey;
          aliceConn.socket.emit("DRAW_CARD", { source: "CLOSED" });
        } else if (state.turnPhase === "DISCARD") {
          const hand = getLatestHand(aliceConn);
          if (hand.length >= 14) {
            lastHandledKey = stepKey;
            aliceConn.socket.emit("DISCARD_CARD", {
              cardId: hand[hand.length - 1].id,
            });
          }
        }
      }
    }

    assert.equal(reachedGameOver, true, "Match should reach GAME_OVER");

    // Wait briefly for async persistCompletedMatch to commit
    const persistedMatches = await waitForCondition(async () => {
      return null;
    }, 50).catch(() => null);
    void persistedMatches;

    let allMatches = [];
    for (let i = 0; i < 40; i += 1) {
      allMatches = await prisma.match.findMany({
        where: { roomCode },
        include: { participants: true },
      });
      if (allMatches.length >= 1 && allMatches[0].participants.length === 2) {
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    assert.equal(allMatches.length, 1, "Exactly 1 match row should be persisted");
    const autoMatch = allMatches[0];
    assert.equal(autoMatch.roomCode, roomCode);
    assert.equal(autoMatch.gameMode, "POOL_RUMMY");
    assert.equal(autoMatch.targetPoints, 101);
    assert.equal(autoMatch.winnerId, alice.id);
    assert.ok(autoMatch.roundsPlayed >= 5, "Should record all rounds played");
    assert.ok(autoMatch.durationSeconds >= 1, "Duration should be >= 1s");

    const alicePart = autoMatch.participants.find((p) => p.userId === alice.id);
    const bobPart = autoMatch.participants.find((p) => p.userId === bob.id);
    assert.ok(alicePart, "Alice participant row must exist");
    assert.ok(bobPart, "Bob participant row must exist");
    assert.equal(alicePart.placement, 1);
    assert.equal(alicePart.isWinner, true);
    assert.equal(alicePart.finalScore, 0);
    assert.equal(alicePart.dropsCount, 0);

    assert.equal(bobPart.placement, 2);
    assert.equal(bobPart.isWinner, false);
    assert.ok(bobPart.finalScore >= 101, "Bob finalScore should be >= 101");
    assert.ok(bobPart.dropsCount >= 5, "Bob dropsCount should be tracked accurately");

    // 2d. Seed additional completed matches across CLOSED_JOKER and LEAST_COUNT
    //     to test multi-mode analytics, falseShowsCount, bestLeastCountScore,
    //     and Global vs Friends Leaderboard ranking!
    const now = Date.now();
    const seedMatch = async ({
      id,
      roomCode: rc,
      gameMode,
      targetPoints,
      roundsPlayed,
      durationSeconds,
      offsetMs,
      rows,
    }) => {
      const createdAt = new Date(now + offsetMs).toISOString();
      const winner = rows.find((r) => r.placement === 1);
      await prisma.match.create({
        data: {
          id,
          roomCode: rc,
          gameMode,
          targetPoints,
          winnerId: winner ? winner.user.id : null,
          roundsPlayed,
          durationSeconds,
          createdAt,
        },
      });
      for (const r of rows) {
        await prisma.matchParticipant.create({
          data: {
            matchId: id,
            userId: r.user.id,
            username: r.user.username,
            finalScore: r.finalScore,
            placement: r.placement,
            isWinner: r.placement === 1,
            dropsCount: r.dropsCount ?? 0,
            falseShowsCount: r.falseShowsCount ?? 0,
            createdAt,
          },
        });
      }
    };

    // Match 2 (CLOSED_JOKER): Bob wins over Alice (Alice drops once)
    await seedMatch({
      id: "match_closed_1",
      roomCode: "CJ1001",
      gameMode: "CLOSED_JOKER",
      targetPoints: 201,
      roundsPlayed: 4,
      durationSeconds: 320,
      offsetMs: 1000,
      rows: [
        { user: bob, finalScore: 25, placement: 1, dropsCount: 0 },
        { user: alice, finalScore: 210, placement: 2, dropsCount: 1 },
      ],
    });

    // Match 3 (LEAST_COUNT): Alice wins with score 12, Charlie 2nd with 85, Alice has 1 false show
    await seedMatch({
      id: "match_lc_1",
      roomCode: "LC1001",
      gameMode: "LEAST_COUNT",
      targetPoints: 101,
      roundsPlayed: 3,
      durationSeconds: 180,
      offsetMs: 2000,
      rows: [
        { user: alice, finalScore: 12, placement: 1, falseShowsCount: 1 },
        { user: charlie, finalScore: 85, placement: 2, falseShowsCount: 0 },
      ],
    });

    // Match 4 (LEAST_COUNT): Charlie wins over Alice (Alice scores 40, still worse than her best 12)
    await seedMatch({
      id: "match_lc_2",
      roomCode: "LC1002",
      gameMode: "LEAST_COUNT",
      targetPoints: 101,
      roundsPlayed: 5,
      durationSeconds: 240,
      offsetMs: 3000,
      rows: [
        { user: charlie, finalScore: 10, placement: 1 },
        { user: alice, finalScore: 40, placement: 2, falseShowsCount: 1 },
      ],
    });

    // Match 5 & 6 (POOL_RUMMY): Charlie wins 2 more against Dave so Charlie has 3 total wins
    await seedMatch({
      id: "match_pool_c1",
      roomCode: "PL2001",
      gameMode: "POOL_RUMMY",
      targetPoints: 101,
      roundsPlayed: 2,
      durationSeconds: 120,
      offsetMs: 4000,
      rows: [
        { user: charlie, finalScore: 10, placement: 1 },
        { user: dave, finalScore: 115, placement: 2 },
      ],
    });
    await seedMatch({
      id: "match_pool_c2",
      roomCode: "PL2002",
      gameMode: "POOL_RUMMY",
      targetPoints: 101,
      roundsPlayed: 2,
      durationSeconds: 110,
      offsetMs: 5000,
      rows: [
        { user: charlie, finalScore: 5, placement: 1 },
        { user: dave, finalScore: 108, placement: 2 },
      ],
    });

    // 2e. Verify GET /api/stats/me authentication & calculations for Alice
    const unauthStats = await httpJson(port, "/api/stats/me");
    assert.equal(unauthStats.status, 401);

    const aliceStatsRes = await httpJson(port, "/api/stats/me", aliceToken);
    assert.equal(aliceStatsRes.status, 200);
    const st = aliceStatsRes.body;

    // Alice played 4 matches:
    //   1. POOL_RUMMY: win (0 pts, 0 drops)
    //   2. CLOSED_JOKER: loss (210 pts, 1 drop)
    //   3. LEAST_COUNT: win (12 pts, 1 falseShow)
    //   4. LEAST_COUNT: loss (40 pts, 1 falseShow)
    assert.equal(st.matchesPlayed, 4);
    assert.equal(st.wins, 2);
    assert.equal(st.winRate, 50);
    assert.equal(st.avgScore, 65.5); // (0 + 210 + 12 + 40) / 4 = 65.5
    assert.equal(st.bestLeastCountScore, 12);
    assert.equal(st.totalDrops, 1);
    assert.equal(st.totalFalseShows, 2);

    // Per-mode breakdown
    assert.equal(st.byMode.POOL_RUMMY.matchesPlayed, 1);
    assert.equal(st.byMode.POOL_RUMMY.wins, 1);
    assert.equal(st.byMode.POOL_RUMMY.winRate, 100);
    assert.equal(st.byMode.POOL_RUMMY.avgScore, 0);

    assert.equal(st.byMode.CLOSED_JOKER.matchesPlayed, 1);
    assert.equal(st.byMode.CLOSED_JOKER.wins, 0);
    assert.equal(st.byMode.CLOSED_JOKER.winRate, 0);
    assert.equal(st.byMode.CLOSED_JOKER.avgScore, 210);

    assert.equal(st.byMode.LEAST_COUNT.matchesPlayed, 2);
    assert.equal(st.byMode.LEAST_COUNT.wins, 1);
    assert.equal(st.byMode.LEAST_COUNT.winRate, 50);
    assert.equal(st.byMode.LEAST_COUNT.avgScore, 26); // (12 + 40) / 2

    // Recent matches (newest first, with opponent names)
    assert.equal(st.recentMatches.length, 4);
    assert.equal(st.recentMatches[0].matchId, "match_lc_2");
    assert.equal(st.recentMatches[0].gameMode, "LEAST_COUNT");
    assert.equal(st.recentMatches[0].placement, 2);
    assert.equal(st.recentMatches[0].finalScore, 40);
    assert.deepEqual(
      st.recentMatches[0].opponents.map((o) => o.username),
      ["CharlieKing"]
    );

    // 2f. Verify GET /api/leaderboard (global public, friends auth-gated, mode filters)
    // Global ALL (public — no token)
    const globalAllRes = await httpJson(
      port,
      "/api/leaderboard?scope=global&mode=ALL"
    );
    assert.equal(globalAllRes.status, 200);
    const globalRows = globalAllRes.body.leaderboard;
    // ZeroMatchUser MUST be excluded (min 1 match played)
    assert.equal(globalRows.length, 4);
    assert.equal(
      globalRows.some((r) => r.username === "ZeroMatchUser"),
      false
    );
    // Expected order:
    //   1. CharlieKing: 3 wins, 75% WR, avgScore (85+10+10+5)/4 = 27.5
    //   2. AliceAce: 2 wins, 50% WR, avgScore 65.5
    //   3. BobBlitz: 1 win, 50% WR
    //   4. DaveDeck: 0 wins, 0% WR
    assert.deepEqual(
      globalRows.map((r) => ({ rank: r.rank, username: r.username, wins: r.wins })),
      [
        { rank: 1, username: "CharlieKing", wins: 3 },
        { rank: 2, username: "AliceAce", wins: 2 },
        { rank: 3, username: "BobBlitz", wins: 1 },
        { rank: 4, username: "DaveDeck", wins: 0 },
      ]
    );

    // Mode filter: LEAST_COUNT (global)
    // Both CharlieKing (1 win, 50% WR, avgScore 47.5) and AliceAce (1 win, 50% WR, avgScore 26)
    // Tie-breaker: wins equal (1), winRate equal (50), LOWER avgScore wins -> AliceAce #1!
    const globalLcRes = await httpJson(
      port,
      "/api/leaderboard?scope=global&mode=LEAST_COUNT"
    );
    assert.equal(globalLcRes.status, 200);
    assert.deepEqual(
      globalLcRes.body.leaderboard.map((r) => ({
        rank: r.rank,
        username: r.username,
        avgScore: r.avgScore,
      })),
      [
        { rank: 1, username: "AliceAce", avgScore: 26 },
        { rank: 2, username: "CharlieKing", avgScore: 47.5 },
      ]
    );

    // Friends scope without auth -> 401
    const unauthFriendsRes = await httpJson(
      port,
      "/api/leaderboard?scope=friends&mode=ALL"
    );
    assert.equal(unauthFriendsRes.status, 401);

    // Friends scope authenticated as Alice -> ONLY Alice & Bob (Charlie & Dave excluded!)
    const friendsAllRes = await httpJson(
      port,
      "/api/leaderboard?scope=friends&mode=ALL",
      aliceToken
    );
    assert.equal(friendsAllRes.status, 200);
    assert.deepEqual(
      friendsAllRes.body.leaderboard.map((r) => ({
        rank: r.rank,
        username: r.username,
        wins: r.wins,
      })),
      [
        { rank: 1, username: "AliceAce", wins: 2 },
        { rank: 2, username: "BobBlitz", wins: 1 },
      ]
    );

    // Friends scope + CLOSED_JOKER mode -> Bob #1 (1 win), Alice #2 (0 wins)
    const friendsCjRes = await httpJson(
      port,
      "/api/leaderboard?scope=friends&mode=CLOSED_JOKER",
      aliceToken
    );
    assert.equal(friendsCjRes.status, 200);
    assert.deepEqual(
      friendsCjRes.body.leaderboard.map((r) => ({
        rank: r.rank,
        username: r.username,
        wins: r.wins,
      })),
      [
        { rank: 1, username: "BobBlitz", wins: 1 },
        { rank: 2, username: "AliceAce", wins: 0 },
      ]
    );
  } finally {
    for (const s of openSockets) {
      try {
        s.disconnect();
      } catch {
        // ignore
      }
    }
    roomManager.dispose();
    await new Promise((resolve) => io.close(() => resolve()));
    await prisma.$disconnect();
    fs.rmSync(tempDbDir, { recursive: true, force: true });
  }
});
