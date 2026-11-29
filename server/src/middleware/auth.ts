import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { prisma } from "../db/prisma";

export interface AuthTokenPayload {
  id?: string;
  userId: string;
  username: string;
  isGuest: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload & { id: string };
}

export interface SafeUserProfile {
  id: string;
  username: string;
  email: string | null;
  profileImage: string | null;
  isGuest: boolean;
  createdAt: string;
}

const SAFE_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  profileImage: true,
  isGuest: true,
  createdAt: true,
} as const;

type RawJwtPayload = Partial<AuthTokenPayload> & {
  id?: unknown;
  userId?: unknown;
  username?: unknown;
  isGuest?: unknown;
};

function extractTokenIdentity(decoded: RawJwtPayload): {
  id: string;
  username: string;
  isGuest: boolean;
} {
  const rawId =
    typeof decoded?.userId === "string" && decoded.userId.trim()
      ? decoded.userId.trim()
      : typeof decoded?.id === "string" && decoded.id.trim()
      ? decoded.id.trim()
      : "";
  const rawUsername =
    typeof decoded?.username === "string" ? decoded.username.trim() : "";
  const isGuest = Boolean(decoded?.isGuest);
  return { id: rawId, username: rawUsername, isGuest };
}

function buildFallbackUsername(baseUsername: string, userId: string): string {
  const cleanBase = baseUsername.slice(0, 14) || "Player";
  const suffix = userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 5) || "user";
  return `${cleanBase}_${suffix}`;
}

/**
 * Ensures the user represented by a verified JWT exists in SQLite `users`.
 *
 * Render deployments use an ephemeral SQLite filesystem, so after a server restart
 * returning browsers still hold valid 30-day JWTs in localStorage whose `users` row
 * was wiped. If the row is missing:
 *  - When the signed token carries a valid `id`/`userId` and `username` (guest or
 *    persistent session), automatically re-create/upsert the row with that exact `id`
 *    and `username` so foreign-key writes (`rooms.host_id`, `room_players.user_id`, etc.)
 *    succeed seamlessly without 500 `FOREIGN KEY constraint failed`.
 *  - Otherwise return `null` so callers reply `401 Unauthorized` and the client cleanly
 *    clears localStorage and prompts a fresh login.
 */
export async function ensureUserExistsFromToken(
  decoded: RawJwtPayload
): Promise<SafeUserProfile | null> {
  const { id, username, isGuest } = extractTokenIdentity(decoded);
  if (!id) {
    return null;
  }

  const existing = await prisma.user.findUnique({
    where: { id },
    select: SAFE_USER_SELECT,
  });
  if (existing) {
    return existing as SafeUserProfile;
  }

  // Row is missing (ephemeral SQLite reset). We can only safely restore if the signed
  // token carries both a non-empty `id` and `username`.
  if (!username) {
    return null;
  }

  // Check if another user row already claimed this username after the reset
  let candidateUsername = username;
  const usernameOwner = await prisma.user.findUnique({
    where: { username: candidateUsername },
    select: { id: true },
  });
  if (usernameOwner && usernameOwner.id !== id) {
    candidateUsername = buildFallbackUsername(username, id);
  }

  const profileImage = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
    candidateUsername
  )}`;

  try {
    await prisma.user.create({
      data: {
        id,
        username: candidateUsername,
        profileImage,
        isGuest,
      },
    });
  } catch {
    // Handle concurrent requests racing to restore the same user row right after a restart
    const raced = await prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });
    if (raced) {
      return raced as SafeUserProfile;
    }

    // Retry once with a disambiguated username if the collision was on username uniqueness
    const retryUsername = `${buildFallbackUsername(username, id)}_${Math.floor(
      10 + Math.random() * 89
    )}`;
    try {
      await prisma.user.create({
        data: {
          id,
          username: retryUsername,
          profileImage: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
            retryUsername
          )}`,
          isGuest,
        },
      });
    } catch {
      const finalCheck = await prisma.user.findUnique({
        where: { id },
        select: SAFE_USER_SELECT,
      });
      return (finalCheck as SafeUserProfile | null) ?? null;
    }
  }

  const restored = await prisma.user.findUnique({
    where: { id },
    select: SAFE_USER_SELECT,
  });
  return (restored as SafeUserProfile | null) ?? null;
}

/**
 * Express authentication middleware:
 *  1. Verifies the Bearer JWT signature & expiry.
 *  2. Ensures the user row exists in SQLite (auto-restoring after ephemeral DB resets
 *     when the signed token carries a valid `id`/`userId` + `username`).
 *  3. Returns 401 Unauthorized if invalid or unrecoverable so the client clears localStorage.
 */
export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication token required" });
    return;
  }

  let decoded: RawJwtPayload;
  try {
    const token = authHeader.split(" ")[1];
    decoded = jwt.verify(token, config.jwtSecret) as RawJwtPayload;
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }

  try {
    const user = await ensureUserExistsFromToken(decoded);
    if (!user) {
      res.status(401).json({ error: "Session expired — please sign in again" });
      return;
    }

    req.user = {
      id: user.id,
      userId: user.id,
      username: user.username,
      isGuest: user.isGuest,
    };
    next();
  } catch (err) {
    console.error("Auth user verification error:", err);
    res.status(401).json({ error: "Authentication failed" });
  }
}
