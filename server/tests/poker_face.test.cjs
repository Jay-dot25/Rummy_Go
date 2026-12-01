// ============================================================================
// Live Poker Face Meter Unit & Socket.IO Integration Tests
// 1. Unit tests against the real client/src/lib/pokerFace.ts classifier & smoother
// 2. Integration tests against the real RoomManager + Socket.IO server for
//    POKER_FACE_UPDATE room broadcast, room isolation, and 1/sec rate limiting.
// ============================================================================

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const jwt = require("jsonwebtoken");
const ts = require("typescript");
const { Server: SocketIOServer } = require("socket.io");
const { io: ClientIO } = require("socket.io-client");

function loadClientPokerFaceModule() {
  const filePath = path.resolve(__dirname, "../../client/src/lib/pokerFace.ts");
  const source = fs.readFileSync(filePath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;

  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require,
    console,
    Date,
    Math,
    Number,
    Object,
    Set,
    Array,
  };
  vm.runInNewContext(transpiled, sandbox, { filename: filePath });
  return mod.exports;
}

function makeBlendshapes(entries) {
  return Object.entries(entries).map(([categoryName, score]) => ({
    categoryName,
    score,
  }));
}

function waitForCount(arr, expectedCount, timeoutMs = 3000, label = "event") {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (arr.length >= expectedCount) {
        clearInterval(timer);
        resolve(arr[arr.length - 1]);
      } else if (Date.now() - start >= timeoutMs) {
        clearInterval(timer);
        reject(
          new Error(
            `Timed out waiting for ${label} (expected >= ${expectedCount}, got ${arr.length})`
          )
        );
      }
    }, 20);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    socket.on("connect_error", (err) => reject(err));
  });
}

test("pokerFace.ts: classifyBlendshapes accurately detects STONE_COLD, SMIRK, SWEATING, and SHOCKED", () => {
  const { classifyBlendshapes, POKER_FACE_META } = loadClientPokerFaceModule();

  // 1. Neutral / steady baseline -> STONE_COLD
  const neutralEmpty = classifyBlendshapes([]);
  assert.equal(neutralEmpty.vibe, "STONE_COLD");
  assert.ok(neutralEmpty.confidence >= 0.55);
  assert.equal(POKER_FACE_META.STONE_COLD.label, "Stone Cold");
  assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(POKER_FACE_META.STONE_COLD.label), "label must not contain emoji");

  const neutralCalm = classifyBlendshapes(
    makeBlendshapes({
      jawOpen: 0.04,
      eyeWideLeft: 0.08,
      eyeWideRight: 0.07,
      mouthSmileLeft: 0.09,
      mouthSmileRight: 0.08,
      browInnerUp: 0.06,
      browDownLeft: 0.05,
      mouthPressLeft: 0.04,
    })
  );
  assert.equal(neutralCalm.vibe, "STONE_COLD");

  // 2. Asymmetric smirk -> SMIRK
  const asymSmirk = classifyBlendshapes(
    makeBlendshapes({
      mouthSmileLeft: 0.58,
      mouthSmileRight: 0.14,
      mouthDimpleLeft: 0.35,
      jawOpen: 0.05,
    })
  );
  assert.equal(asymSmirk.vibe, "SMIRK");
  assert.ok(asymSmirk.confidence >= 0.45);
  assert.equal(POKER_FACE_META.SMIRK.label, "Sus Smirk");
  assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(POKER_FACE_META.SMIRK.label), "label must not contain emoji");

  // 3. Elevated symmetric smile -> SMIRK
  const fullSmirk = classifyBlendshapes(
    makeBlendshapes({
      mouthSmileLeft: 0.62,
      mouthSmileRight: 0.58,
    })
  );
  assert.equal(fullSmirk.vibe, "SMIRK");

  // 4. Brow tension / lip press -> SWEATING
  const sweatingBrows = classifyBlendshapes(
    makeBlendshapes({
      browInnerUp: 0.68,
      browDownLeft: 0.52,
      browDownRight: 0.48,
      mouthPressLeft: 0.35,
      mouthPressRight: 0.32,
    })
  );
  assert.equal(sweatingBrows.vibe, "SWEATING");
  assert.ok(sweatingBrows.confidence >= 0.45);
  assert.equal(POKER_FACE_META.SWEATING.label, "Sweating");
  assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(POKER_FACE_META.SWEATING.label), "label must not contain emoji");

  const sweatingLips = classifyBlendshapes(
    makeBlendshapes({
      browInnerUp: 0.56,
      mouthPressLeft: 0.64,
      mouthPressRight: 0.61,
    })
  );
  assert.equal(sweatingLips.vibe, "SWEATING");

  // 5. High jawOpen + wide eyes -> SHOCKED
  const shocked = classifyBlendshapes(
    makeBlendshapes({
      jawOpen: 0.74,
      eyeWideLeft: 0.66,
      eyeWideRight: 0.69,
      browOuterUpLeft: 0.45,
      browOuterUpRight: 0.42,
    })
  );
  assert.equal(shocked.vibe, "SHOCKED");
  assert.ok(shocked.confidence >= 0.6);
  assert.equal(POKER_FACE_META.SHOCKED.label, "Shocked");
  assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(POKER_FACE_META.SHOCKED.label), "label must not contain emoji");
});

test("pokerFace.ts: PokerFaceSmoother applies 3-frame rolling average and 1.5s debounce", () => {
  const { PokerFaceSmoother } = loadClientPokerFaceModule();
  const smoother = new PokerFaceSmoother({ windowSize: 3, debounceMs: 1500 });

  const calm = makeBlendshapes({ jawOpen: 0.02, mouthSmileLeft: 0.04 });
  const shock = makeBlendshapes({
    jawOpen: 0.85,
    eyeWideLeft: 0.8,
    eyeWideRight: 0.8,
  });

  // Initial calm frames establish baseline STONE_COLD immediately
  const f1 = smoother.push(calm, 1000);
  assert.equal(f1.vibe, "STONE_COLD");
  assert.equal(f1.changed, true);

  const f2 = smoother.push(calm, 1330);
  assert.equal(f2.vibe, "STONE_COLD");
  assert.equal(f2.changed, false);

  const f3 = smoother.push(calm, 1660);
  assert.equal(f3.vibe, "STONE_COLD");
  assert.equal(f3.changed, false);

  // A single-frame shock twitch is smoothed out by the 3-frame rolling window (no transition)
  const twitch = smoother.push(shock, 2000);
  assert.equal(twitch.vibe, "STONE_COLD");
  assert.equal(twitch.changed, false);

  // Returning to calm keeps STONE_COLD steady and flushes the twitch out of the 3-frame buffer
  const backCalm = smoother.push(calm, 2330);
  assert.equal(backCalm.vibe, "STONE_COLD");
  assert.equal(backCalm.changed, false);
  const backCalm2 = smoother.push(calm, 2660);
  assert.equal(backCalm2.vibe, "STONE_COLD");
  assert.equal(backCalm2.changed, false);

  // Sustained shock starts debounce timer once rolling average crosses threshold
  const s1 = smoother.push(shock, 3000); // rolling avg still has 2 calms + 1 shock
  assert.equal(s1.vibe, "STONE_COLD");
  assert.equal(s1.changed, false);

  const s2 = smoother.push(shock, 3330); // rolling avg now 2 shocks + 1 calm -> SHOCKED pending at t=3330
  assert.equal(s2.vibe, "STONE_COLD");
  assert.equal(s2.changed, false);
  assert.equal(s2.candidateVibe, "SHOCKED");

  // Still inside 1500ms debounce window (t = 4500, elapsed = 1170ms < 1500ms) -> not emitted yet
  const s3 = smoother.push(shock, 4500);
  assert.equal(s3.vibe, "STONE_COLD");
  assert.equal(s3.changed, false);

  // Past 1500ms debounce window (t = 4900, elapsed = 1570ms >= 1500ms) -> emits SHOCKED!
  const s4 = smoother.push(shock, 4900);
  assert.equal(s4.vibe, "SHOCKED");
  assert.equal(s4.changed, true);

  // Subsequent identical SHOCKED frames do not re-emit
  const s5 = smoother.push(shock, 5230);
  assert.equal(s5.vibe, "SHOCKED");
  assert.equal(s5.changed, false);
});

test("Socket.IO POKER_FACE_UPDATE: room broadcast, isolation, 1/sec rate limiting, and leave/camera-off clear", async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "rummy-pokerface-"));
  const dbPath = path.join(tempDir, "pokerface.db");

  const prevEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
    LIVEKIT_URL: process.env.LIVEKIT_URL,
  };

  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env.JWT_SECRET = "poker_face_socket_test_secret_32chars_min";
  process.env.LIVEKIT_API_KEY = "test_lk_key";
  process.env.LIVEKIT_API_SECRET = "test_lk_secret_32chars_minimum_len";
  process.env.LIVEKIT_URL = "ws://localhost:7880";

  const { prisma } = require("../dist/db/prisma");
  const { RoomManager } = require("../dist/socket/roomManager");
  const { socketAuthMiddleware } = require("../dist/socket/authMiddleware");

  const httpServer = http.createServer();
  const io = new SocketIOServer(httpServer, {
    transports: ["websocket"],
  });
  io.use(socketAuthMiddleware);

  // Use the real default 1000ms rate limit
  const roomManager = new RoomManager(io, {
    turnTimeLimitSeconds: 30,
    tossDurationMs: 50,
  });
  io.on("connection", (socket) => roomManager.handleConnection(socket));

  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const port = httpServer.address().port;
  const openSockets = [];

  t.after(async () => {
    for (const s of openSockets) {
      try {
        s.disconnect();
      } catch {}
    }
    roomManager.dispose();
    await new Promise((resolve) => io.close(() => resolve()));
    await new Promise((resolve) => httpServer.close(() => resolve()));
    await sleep(80);
    await prisma.$disconnect();

    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    try {
      fs.rmSync(tempDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    } catch {}
  });

  // Seed 3 users and 2 rooms (Room A has Alice & Bob; Room B has Charlie)
  const alice = await prisma.user.create({
    data: { username: "PFAlice", isGuest: true },
  });
  const bob = await prisma.user.create({
    data: { username: "PFBob", isGuest: true },
  });
  const charlie = await prisma.user.create({
    data: { username: "PFCharlie", isGuest: true },
  });

  await prisma.room.create({
    data: {
      roomCode: "PFR001",
      roomName: "Poker Face Room A",
      hostId: alice.id,
      maxPlayers: 4,
      targetPoints: 101,
      gameMode: "POOL_RUMMY",
      status: "WAITING",
    },
  });
  await prisma.room.create({
    data: {
      roomCode: "PFR002",
      roomName: "Poker Face Room B",
      hostId: charlie.id,
      maxPlayers: 4,
      targetPoints: 101,
      gameMode: "LEAST_COUNT",
      status: "WAITING",
    },
  });

  const sign = (u) =>
    jwt.sign(
      { userId: u.id, username: u.username, isGuest: true },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

  const clientA = await connectSocket(port, sign(alice), openSockets);
  const clientB = await connectSocket(port, sign(bob), openSockets);
  const clientC = await connectSocket(port, sign(charlie), openSockets);

  clientA.events.PLAYER_POKER_FACE = [];
  clientB.events.PLAYER_POKER_FACE = [];
  clientC.events.PLAYER_POKER_FACE = [];

  // Join rooms
  clientA.socket.emit("JOIN_ROOM", { roomCode: "PFR001" });
  clientB.socket.emit("JOIN_ROOM", { roomCode: "PFR001" });
  clientC.socket.emit("JOIN_ROOM", { roomCode: "PFR002" });
  await waitForCount(
    (clientB.events.ROOM_PLAYERS_UPDATE =
      clientB.events.ROOM_PLAYERS_UPDATE || []),
    1,
    3000,
    "Room A lobby sync"
  );
  await waitForCount(
    (clientC.events.ROOM_PLAYERS_UPDATE =
      clientC.events.ROOM_PLAYERS_UPDATE || []),
    1,
    3000,
    "Room B lobby sync"
  );

  // 1. Alice emits valid POKER_FACE_UPDATE -> Room A receives PLAYER_POKER_FACE, Room B gets ZERO
  clientA.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "SMIRK",
    confidence: 0.87,
  });

  const bobRecv1 = await waitForCount(
    clientB.events.PLAYER_POKER_FACE,
    1,
    2500,
    "Bob PLAYER_POKER_FACE #1"
  );
  assert.equal(bobRecv1.userId, alice.id);
  assert.equal(bobRecv1.vibe, "SMIRK");
  assert.equal(bobRecv1.confidence, 0.87);
  assert.equal(typeof bobRecv1.updatedAt, "number");

  // 2. Server-side rate limiting (max 1 update/sec/player):
  // Immediately emit 3 more updates within < 200ms -> ALL must be dropped!
  clientA.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "SHOCKED",
    confidence: 0.92,
  });
  clientA.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "SWEATING",
    confidence: 0.81,
  });
  clientA.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "STONE_COLD",
    confidence: 0.9,
  });

  // Also test spoofed roomCode from Charlie targeting Room A (must be ignored!)
  clientC.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "SHOCKED",
    confidence: 0.99,
  });

  // Also test invalid vibe string from Bob (must be ignored!)
  clientB.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "INVALID_VIBE",
    confidence: 0.99,
  });

  await sleep(250);
  assert.equal(
    clientB.events.PLAYER_POKER_FACE.length,
    1,
    "Rate-limited rapid updates, spoofed roomCode, and invalid vibe must NOT broadcast"
  );
  assert.equal(
    clientC.events.PLAYER_POKER_FACE.length,
    0,
    "Other room must receive ZERO PLAYER_POKER_FACE events"
  );

  // 3. After >= 1000ms window passes, Alice's next update broadcasts cleanly!
  await sleep(850);
  clientA.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "SHOCKED",
    confidence: 0.94,
  });

  const bobRecv2 = await waitForCount(
    clientB.events.PLAYER_POKER_FACE,
    2,
    2500,
    "Bob PLAYER_POKER_FACE #2 after rate-limit window"
  );
  assert.equal(bobRecv2.userId, alice.id);
  assert.equal(bobRecv2.vibe, "SHOCKED");
  assert.equal(bobRecv2.confidence, 0.94);

  // 4. Camera-off clear (vibe: null) broadcasts immediately without being blocked by rate limit
  clientA.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: null,
    confidence: 0,
  });

  const bobRecvClear = await waitForCount(
    clientB.events.PLAYER_POKER_FACE,
    3,
    2500,
    "Bob PLAYER_POKER_FACE clear on camera off"
  );
  assert.equal(bobRecvClear.userId, alice.id);
  assert.equal(bobRecvClear.vibe, null);

  // 5. Bob broadcasts SWEATING then leaves -> Alice receives automatic null clear
  clientB.socket.emit("POKER_FACE_UPDATE", {
    roomCode: "PFR001",
    vibe: "SWEATING",
    confidence: 0.78,
  });
  await waitForCount(
    clientA.events.PLAYER_POKER_FACE,
    4,
    2500,
    "Alice receives Bob SWEATING"
  );

  clientB.socket.emit("LEAVE_ROOM");
  const aliceLeaveClear = await waitForCount(
    clientA.events.PLAYER_POKER_FACE,
    5,
    2500,
    "Alice receives Bob leave clear"
  );
  assert.equal(aliceLeaveClear.userId, bob.id);
  assert.equal(aliceLeaveClear.vibe, null);
});
