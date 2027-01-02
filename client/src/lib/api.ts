import {
  FriendItem,
  GameMode,
  LeaderboardModeFilter,
  LeaderboardResponse,
  LeaderboardScope,
  MatchHistoryItem,
  OutgoingFriendRequest,
  PendingFriendRequest,
  PlayerStatsResponse,
  RoomInfo,
  User,
} from "../types";
import { getApiBaseUrl } from "./serverUrl";

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * Render can pause an idle web service. Probe the health endpoint before a
 * room-creation POST so its first wake-up request cannot leave behind a failed
 * or ambiguous room mutation.
 */
async function waitForApiReady(): Promise<void> {
  const deadline = Date.now() + 75_000;
  let lastFailure: unknown;

  while (Date.now() < deadline) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/health`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      if (response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { status?: string }
          | null;
        if (payload?.status === "ok") return;
      }
      lastFailure = new Error(`Health check returned HTTP ${response.status}`);
    } catch (error) {
      lastFailure = error;
    } finally {
      clearTimeout(timeout);
    }

    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }

  console.warn("Backend did not become ready before room creation", lastFailure);
  throw new ApiError(
    "The game server is waking up. Please try again in a moment.",
    503
  );
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rummy_token") : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      (data as { error?: string }).error || "An unexpected error occurred",
      response.status
    );
  }

  return data as T;
}

export const api = {
  // Auth
  register: (body: { username: string; email: string; password: string }) =>
    apiRequest<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  login: (body: { login: string; password: string }) =>
    apiRequest<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  guestLogin: (body: { displayName?: string }) =>
    apiRequest<{ token: string; user: User }>("/api/auth/guest", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getMe: () => apiRequest<{ user: User }>("/api/auth/me"),

  updateProfile: (body: { username?: string; avatarSeed?: string }) =>
    apiRequest<{ user: User; token: string }>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  // Rooms
  createRoom: async (body: {
    roomName?: string;
    maxPlayers?: number;
    targetPoints?: number;
    gameMode?: GameMode;
    roundCount?: number;
    entryPoints?: number;
    turnTimeLimitSeconds?: number;
    password?: string;
    deckCount?: number;
  }) => {
    await waitForApiReady();
    return apiRequest<{ room: RoomInfo }>("/api/rooms/create", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getRoom: (code: string) => apiRequest<{ room: RoomInfo }>(`/api/rooms/${code}`),

  // LiveKit Video
  getLiveKitToken: (roomCode: string) =>
    apiRequest<{ token: string; serverUrl: string; identity: string; username: string }>(
      "/api/livekit/token",
      {
        method: "POST",
        body: JSON.stringify({ roomCode }),
      }
    ),

  // Friends & Social
  getFriends: () =>
    apiRequest<{
      friends: FriendItem[];
      pendingRequests: PendingFriendRequest[];
      outgoingRequests?: OutgoingFriendRequest[];
    }>("/api/friends"),

  sendFriendRequest: (
    target: string | { username?: string; targetUserId?: string }
  ) =>
    apiRequest<{ message: string }>("/api/friends/request", {
      method: "POST",
      body: JSON.stringify(
        typeof target === "string" ? { username: target } : target
      ),
    }),

  respondFriendRequest: (
    requestId: string,
    action: "ACCEPT" | "DECLINE" | "REJECT"
  ) =>
    apiRequest<{ message: string }>("/api/friends/respond", {
      method: "POST",
      body: JSON.stringify({ requestId, action }),
    }),

  removeFriend: (friendId: string) =>
    apiRequest<{ message: string }>(
      `/api/friends/${encodeURIComponent(friendId)}`,
      {
        method: "DELETE",
      }
    ),

  getHistory: () => apiRequest<{ history: MatchHistoryItem[] }>("/api/friends/history"),

  // Player Analytics & Leaderboards
  getMyStats: () => apiRequest<PlayerStatsResponse>("/api/stats/me"),

  getLeaderboard: (
    scope: LeaderboardScope = "global",
    mode: LeaderboardModeFilter = "ALL"
  ) =>
    apiRequest<LeaderboardResponse>(
      `/api/leaderboard?scope=${encodeURIComponent(scope)}&mode=${encodeURIComponent(mode)}`
    ),
};

