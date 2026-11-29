/**
 * Tests recovery from ephemeral SQLite resets (e.g. Render container restarts):
 *  1. Creating a room with a valid guest JWT whose user row was wiped from SQLite
 *     auto-restores the user row with the exact id & username and returns 201 (NOT 500 FK error).
 *  2. GET /api/auth/me with a valid signed JWT (id + username) whose row was wiped
 *     auto-restores the user row and returns 200 without leaking passwordHash.
 *  3. Valid signed JWT missing username whose row was wiped returns 401 Unauthorized
 *     (never 404 or 500) so the client cleanly clears localStorage and prompts a fresh login.
 *  4. Concurrent requests after a DB reset (parallel /me + /rooms/create) succeed without
 *     race-condition UNIQUE or FOREIGN KEY errors.
 *  5. Username collision after a DB reset still restores the exact user ID and allows room creation.
 */
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "rummygo-test-ephemeral-jwt-secret";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");

const { config } = require("../dist/config");
const { prisma } = require("../dist/db/prisma");
const { authRouter, generateToken } = require("../dist/routes/auth");
const { createRoomsRouter } = require("../dist/routes/rooms");

async function startTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRouter);
  app.use("/api/rooms", createRoomsRouter());

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("Ephemeral SQLite reset: POST /api/rooms/create with wiped guest JWT auto-restores user row and returns 201 (no FK constraint error)", async () => {
  const { baseUrl, close } = await startTestApp();
  const suffix = Date.now().toString(36);
  const createdUserIds = [];
  const createdRoomIds = [];

  try {
    // 1. Obtain a real guest session JWT
    const guestRes = await fetch(`${baseUrl}/api/auth/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: `Ephemeral_${suffix}` }),
    });
    assert.strictEqual(guestRes.status, 200);
    const { token, user } = await guestRes.json();
    assert.ok(token && user.id && user.username);
    createdUserIds.push(user.id);

    // 2. Simulate Render ephemeral SQLite reset by wiping this user row directly
    await prisma.user.delete({ where: { id: user.id } });
    const gone = await prisma.user.findUnique({ where: { id: user.id } });
    assert.strictEqual(gone, null, "User row must be deleted before creating room");

    // 3. Immediately call POST /api/rooms/create with the surviving localStorage JWT
    const roomRes = await fetch(`${baseUrl}/api/rooms/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        roomName: "Post-Restart Render Room",
        maxPlayers: 4,
        targetPoints: 101,
        gameMode: "POOL_RUMMY",
      }),
    });

    assert.strictEqual(
      roomRes.status,
      201,
      `Expected 201 Created instead of 500 FK error, got ${roomRes.status}`
    );
    const roomBody = await roomRes.json();
    assert.ok(roomBody.room && roomBody.room.roomCode);
    assert.strictEqual(roomBody.room.hostId, user.id);
    createdRoomIds.push(roomBody.room.id);

    // 4. Confirm GET /api/rooms/:code resolves the joined host relation cleanly
    const fetchedRes = await fetch(`${baseUrl}/api/rooms/${roomBody.room.roomCode}`);
    assert.strictEqual(fetchedRes.status, 200);
    const fetchedBody = await fetchedRes.json();
    assert.strictEqual(fetchedBody.room.host.id, user.id);
    assert.strictEqual(fetchedBody.room.host.username, user.username);

    // 5. Confirm the user row was restored in SQLite with exact id & username
    const restored = await prisma.user.findUnique({ where: { id: user.id } });
    assert.ok(restored, "User row must be re-created in SQLite");
    assert.strictEqual(restored.id, user.id);
    assert.strictEqual(restored.username, user.username);
    assert.strictEqual(restored.isGuest, true);
  } finally {
    await close();
    for (const rid of createdRoomIds) {
      await prisma.room.delete({ where: { id: rid } }).catch(() => {});
    }
    for (const uid of createdUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
  }
});

test("Ephemeral SQLite reset: GET /api/auth/me restores valid signed token (id + username), returns 401 for unrecoverable token without username", async () => {
  const { baseUrl, close } = await startTestApp();
  const suffix = Date.now().toString(36);
  const wipedUserId = crypto.randomUUID();
  const wipedUsername = `Surviving_${suffix}`;
  const unrecoverableId = crypto.randomUUID();

  try {
    // Valid signed token with id & username whose row does not exist in SQLite
    const validToken = generateToken({
      userId: wipedUserId,
      username: wipedUsername,
      isGuest: false,
    });

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    assert.strictEqual(meRes.status, 200);
    const meBody = await meRes.json();
    assert.strictEqual(meBody.user.id, wipedUserId);
    assert.strictEqual(meBody.user.username, wipedUsername);
    assert.strictEqual("passwordHash" in meBody.user, false);

    // Validly signed token missing username (unrecoverable) -> MUST return 401 Unauthorized
    const incompleteToken = jwt.sign(
      { userId: unrecoverableId, isGuest: false },
      config.jwtSecret,
      { expiresIn: "1h" }
    );

    const meUnrec = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${incompleteToken}` },
    });
    assert.strictEqual(meUnrec.status, 401);

    const roomUnrec = await fetch(`${baseUrl}/api/rooms/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${incompleteToken}`,
      },
      body: JSON.stringify({ roomName: "Should Reject" }),
    });
    assert.strictEqual(roomUnrec.status, 401);
  } finally {
    await close();
    await prisma.user.delete({ where: { id: wipedUserId } }).catch(() => {});
    await prisma.user.delete({ where: { id: unrecoverableId } }).catch(() => {});
  }
});

test("Ephemeral SQLite reset: concurrent /api/auth/me + /api/rooms/create and username collision recover cleanly", async () => {
  const { baseUrl, close } = await startTestApp();
  const suffix = Date.now().toString(36);
  const returningId = crypto.randomUUID();
  const collidingId = crypto.randomUUID();
  const sharedName = `Collide_${suffix}`;
  const createdRoomIds = [];

  try {
    // Another player already claimed `sharedName` after the reset
    await prisma.user.create({
      data: { id: collidingId, username: sharedName, isGuest: true },
    });

    const returningToken = generateToken({
      userId: returningId,
      username: sharedName,
      isGuest: true,
    });

    // Fire GET /api/auth/me and POST /api/rooms/create concurrently
    const [meRes, roomRes] = await Promise.all([
      fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${returningToken}` },
      }),
      fetch(`${baseUrl}/api/rooms/create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${returningToken}`,
        },
        body: JSON.stringify({
          roomName: "Concurrent Reset Room",
          gameMode: "LEAST_COUNT",
        }),
      }),
    ]);

    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(roomRes.status, 201);
    const roomBody = await roomRes.json();
    assert.strictEqual(roomBody.room.hostId, returningId);
    assert.strictEqual(roomBody.room.gameMode, "LEAST_COUNT");
    createdRoomIds.push(roomBody.room.id);
  } finally {
    await close();
    for (const rid of createdRoomIds) {
      await prisma.room.delete({ where: { id: rid } }).catch(() => {});
    }
    await prisma.user.delete({ where: { id: returningId } }).catch(() => {});
    await prisma.user.delete({ where: { id: collidingId } }).catch(() => {});
  }
});
