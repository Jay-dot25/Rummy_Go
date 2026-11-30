import { Request, Response, Router } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { MatchParticipantRecord, MatchRecord, prisma } from "../db/prisma";
import { GameMode } from "../engine/types";
import {
  AuthenticatedRequest,
  authMiddleware,
  AuthTokenPayload,
  ensureUserExistsFromToken,
} from "../middleware/auth";

export interface ModeStatsSummary {
  matchesPlayed: number;
  wins: number;
  winRate: number;
  avgScore: number;
  bestScore: number | null;
}

export interface MatchOpponentSummary {
  userId: string;
  username: string;
  placement: number;
  finalScore: number;
  isWinner: boolean;
}

export interface RecentMatchSummary {
  matchId: string;
  roomCode: string;
  gameMode: GameMode;
  targetPoints: number;
  roundsPlayed: number;
  durationSeconds: number;
  placement: number;
  finalScore: number;
  isWinner: boolean;
  dropsCount: number;
  falseShowsCount: number;
  createdAt: string;
  opponents: MatchOpponentSummary[];
  players: MatchOpponentSummary[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  profileImage: string | null;
  matchesPlayed: number;
  wins: number;
  winRate: number;
  avgScore: number;
}

const VALID_MODES: readonly GameMode[] = [
  "POOL_RUMMY",
  "CLOSED_JOKER",
  "LEAST_COUNT",
] as const;

function normalizeMode(raw: unknown): GameMode {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase();
    if (upper === "CLOSED_JOKER") return "CLOSED_JOKER";
    if (upper === "LEAST_COUNT") return "LEAST_COUNT";
  }
  return "POOL_RUMMY";
}

function normalizeLeaderboardMode(raw: unknown): "ALL" | GameMode {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase();
    if (upper === "POOL_RUMMY") return "POOL_RUMMY";
    if (upper === "CLOSED_JOKER") return "CLOSED_JOKER";
    if (upper === "LEAST_COUNT") return "LEAST_COUNT";
  }
  return "ALL";
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

async function resolveOptionalUser(
  req: Request
): Promise<(AuthTokenPayload & { id: string }) | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, config.jwtSecret) as Partial<AuthTokenPayload> & {
      id?: string;
    };
    const user = await ensureUserExistsFromToken(decoded);
    if (!user) return null;
    return {
      id: user.id,
      userId: user.id,
      username: user.username,
      isGuest: user.isGuest,
    };
  } catch {
    return null;
  }
}

export const statsRouter = Router();
export const leaderboardRouter = Router();

/**
 * GET /api/stats/me (authenticated)
 * Returns overall stats, per-mode breakdown (POOL_RUMMY, CLOSED_JOKER, LEAST_COUNT),
 * and the user's last 20 matches with opponent names, placement, final score, mode, and date.
 */
statsRouter.get(
  "/me",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;

      const participations = await prisma.matchParticipant.findMany({
        where: { userId },
        include: {
          match: {
            include: {
              participants: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      const matchesPlayed = participations.length;
      let wins = 0;
      let totalScoreSum = 0;
      let totalDrops = 0;
      let totalFalseShows = 0;
      let bestLeastCountScore: number | null = null;

      const modeAccumulators: Record<
        GameMode,
        {
          matchesPlayed: number;
          wins: number;
          scoreSum: number;
          bestScore: number | null;
        }
      > = {
        POOL_RUMMY: { matchesPlayed: 0, wins: 0, scoreSum: 0, bestScore: null },
        CLOSED_JOKER: { matchesPlayed: 0, wins: 0, scoreSum: 0, bestScore: null },
        LEAST_COUNT: { matchesPlayed: 0, wins: 0, scoreSum: 0, bestScore: null },
      };

      // Sort strictly descending by match createdAt (falling back to participant createdAt)
      const sorted = [...participations].sort((a, b) => {
        const aMatch = a.match as Partial<MatchRecord> | null | undefined;
        const bMatch = b.match as Partial<MatchRecord> | null | undefined;
        const aTime = new Date(aMatch?.createdAt || a.createdAt || 0).getTime();
        const bTime = new Date(bMatch?.createdAt || b.createdAt || 0).getTime();
        return bTime - aTime;
      });

      const recentMatches: RecentMatchSummary[] = [];

      for (const part of sorted) {
        const matchObj = part.match as
          | (Partial<MatchRecord> & { participants?: MatchParticipantRecord[] })
          | null
          | undefined;
        const mode = normalizeMode(matchObj?.gameMode);
        const finalScore = Number(part.finalScore ?? 0);
        const isWinner = Boolean(part.isWinner);
        const dropsCount = Number(part.dropsCount ?? 0);
        const falseShowsCount = Number(part.falseShowsCount ?? 0);

        if (isWinner) wins += 1;
        totalScoreSum += finalScore;
        totalDrops += dropsCount;
        totalFalseShows += falseShowsCount;

        if (mode === "LEAST_COUNT") {
          if (bestLeastCountScore === null || finalScore < bestLeastCountScore) {
            bestLeastCountScore = finalScore;
          }
        }

        const bucket = modeAccumulators[mode];
        bucket.matchesPlayed += 1;
        if (isWinner) bucket.wins += 1;
        bucket.scoreSum += finalScore;
        if (bucket.bestScore === null || finalScore < bucket.bestScore) {
          bucket.bestScore = finalScore;
        }

        if (recentMatches.length < 20) {
          const allParticipants = (matchObj?.participants ?? [])
            .map((p) => ({
              userId: p.userId,
              username: p.username,
              placement: Number(p.placement ?? 1),
              finalScore: Number(p.finalScore ?? 0),
              isWinner: Boolean(p.isWinner),
            }))
            .sort((x, y) => x.placement - y.placement);

          const opponents = allParticipants.filter((p) => p.userId !== userId);

          recentMatches.push({
            matchId: part.matchId,
            roomCode: matchObj?.roomCode || "TABLE",
            gameMode: mode,
            targetPoints: Number(matchObj?.targetPoints ?? 101),
            roundsPlayed: Number(matchObj?.roundsPlayed ?? 1),
            durationSeconds: Number(matchObj?.durationSeconds ?? 0),
            placement: Number(part.placement ?? 1),
            finalScore,
            isWinner,
            dropsCount,
            falseShowsCount,
            createdAt: matchObj?.createdAt || part.createdAt,
            opponents,
            players: allParticipants,
          });
        }
      }

      const byMode: Record<GameMode, ModeStatsSummary> = {
        POOL_RUMMY: { matchesPlayed: 0, wins: 0, winRate: 0, avgScore: 0, bestScore: null },
        CLOSED_JOKER: { matchesPlayed: 0, wins: 0, winRate: 0, avgScore: 0, bestScore: null },
        LEAST_COUNT: { matchesPlayed: 0, wins: 0, winRate: 0, avgScore: 0, bestScore: null },
      };

      for (const mode of VALID_MODES) {
        const b = modeAccumulators[mode];
        byMode[mode] = {
          matchesPlayed: b.matchesPlayed,
          wins: b.wins,
          winRate:
            b.matchesPlayed > 0 ? round1((b.wins / b.matchesPlayed) * 100) : 0,
          avgScore:
            b.matchesPlayed > 0 ? round1(b.scoreSum / b.matchesPlayed) : 0,
          bestScore: b.bestScore,
        };
      }

      const winRate =
        matchesPlayed > 0 ? round1((wins / matchesPlayed) * 100) : 0;
      const avgScore =
        matchesPlayed > 0 ? round1(totalScoreSum / matchesPlayed) : 0;

      res.json({
        matchesPlayed,
        wins,
        winRate,
        avgScore,
        bestLeastCountScore,
        totalDrops,
        totalFalseShows,
        byMode,
        recentMatches,
      });
    } catch (error) {
      console.error("GET /api/stats/me error:", error);
      res.status(500).json({ error: "Failed to load player analytics" });
    }
  }
);

/**
 * GET /api/leaderboard?scope=global|friends&mode=ALL|POOL_RUMMY|CLOSED_JOKER|LEAST_COUNT
 * - scope=friends requires authentication; scope=global is public or authenticated.
 * - Top 50 players ranked by wins DESC, winRate DESC, avgScore ASC (min 1 match played).
 */
leaderboardRouter.get(
  "/",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const rawScope =
        typeof req.query.scope === "string"
          ? req.query.scope.trim().toLowerCase()
          : "global";
      const scope: "global" | "friends" =
        rawScope === "friends" ? "friends" : "global";
      const mode = normalizeLeaderboardMode(req.query.mode);

      let currentUser: (AuthTokenPayload & { id: string }) | null = null;
      if (scope === "friends") {
        currentUser = await resolveOptionalUser(req);
        if (!currentUser) {
          res
            .status(401)
            .json({ error: "Authentication required for Friends leaderboard" });
          return;
        }
      } else {
        currentUser = await resolveOptionalUser(req);
      }

      // Build allowed user ID set for Friends scope
      let allowedUserIds: Set<string> | null = null;
      if (scope === "friends" && currentUser) {
        allowedUserIds = new Set<string>([currentUser.userId]);
        const friendships = await prisma.friendship.findMany({
          where: {
            status: "ACCEPTED",
            OR: [
              { requesterId: currentUser.userId },
              { addresseeId: currentUser.userId },
            ],
          },
        });
        for (const f of friendships) {
          const otherId =
            f.requesterId === currentUser.userId ? f.addresseeId : f.requesterId;
          if (otherId) allowedUserIds.add(otherId);
        }

        // Also check legacy `friends` table if populated
        if (typeof prisma.friend?.findMany === "function") {
          const legacyFriends = await prisma.friend.findMany({
            where: {
              status: "ACCEPTED",
              OR: [
                { senderId: currentUser.userId },
                { receiverId: currentUser.userId },
              ],
            },
          });
          for (const lf of legacyFriends) {
            const otherId =
              lf.senderId === currentUser.userId ? lf.receiverId : lf.senderId;
            if (otherId) allowedUserIds.add(otherId);
          }
        }
      }

      const participants = await prisma.matchParticipant.findMany({
        include: {
          match: true,
          user: {
            select: {
              id: true,
              username: true,
              profileImage: true,
            },
          },
        },
      });

      const aggregates = new Map<
        string,
        {
          userId: string;
          username: string;
          profileImage: string | null;
          matchesPlayed: number;
          wins: number;
          totalScore: number;
        }
      >();

      for (const part of participants) {
        if (allowedUserIds && !allowedUserIds.has(part.userId)) {
          continue;
        }

        const matchObj = part.match as Partial<MatchRecord> | null | undefined;
        if (!matchObj) continue;

        const matchMode = normalizeMode(matchObj.gameMode);
        if (mode !== "ALL" && matchMode !== mode) {
          continue;
        }

        const userObj = part.user as
          | { id?: string; username?: string; profileImage?: string | null }
          | null
          | undefined;

        let agg = aggregates.get(part.userId);
        if (!agg) {
          agg = {
            userId: part.userId,
            username: userObj?.username || part.username || "Player",
            profileImage: userObj?.profileImage ?? null,
            matchesPlayed: 0,
            wins: 0,
            totalScore: 0,
          };
          aggregates.set(part.userId, agg);
        } else if (userObj?.username) {
          agg.username = userObj.username;
          if (userObj.profileImage) {
            agg.profileImage = userObj.profileImage;
          }
        }

        agg.matchesPlayed += 1;
        if (part.isWinner) agg.wins += 1;
        agg.totalScore += Number(part.finalScore ?? 0);
      }

      const ranked: LeaderboardEntry[] = Array.from(aggregates.values())
        .filter((a) => a.matchesPlayed >= 1)
        .map((a) => ({
          rank: 0,
          userId: a.userId,
          username: a.username,
          profileImage: a.profileImage,
          matchesPlayed: a.matchesPlayed,
          wins: a.wins,
          winRate: round1((a.wins / a.matchesPlayed) * 100),
          avgScore: round1(a.totalScore / a.matchesPlayed),
        }))
        .sort((a, b) => {
          if (b.wins !== a.wins) return b.wins - a.wins;
          if (b.winRate !== a.winRate) return b.winRate - a.winRate;
          if (a.avgScore !== b.avgScore) return a.avgScore - b.avgScore;
          if (b.matchesPlayed !== a.matchesPlayed) {
            return b.matchesPlayed - a.matchesPlayed;
          }
          return a.username.localeCompare(b.username);
        })
        .slice(0, 50)
        .map((entry, idx) => ({
          ...entry,
          rank: idx + 1,
        }));

      res.json({
        scope,
        mode,
        leaderboard: ranked,
      });
    } catch (error) {
      console.error("GET /api/leaderboard error:", error);
      res.status(500).json({ error: "Failed to load leaderboard" });
    }
  }
);
