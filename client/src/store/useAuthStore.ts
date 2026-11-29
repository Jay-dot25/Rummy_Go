import { create } from "zustand";
import { api, ApiError } from "../lib/api";
import { User } from "../types";

const STORAGE_TOKEN_KEY = "rummy_token";
const STORAGE_USER_KEY = "rummy_user";

function readStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<User>;
    if (parsed && typeof parsed.id === "string" && typeof parsed.username === "string") {
      return {
        id: parsed.id,
        username: parsed.username,
        email: typeof parsed.email === "string" ? parsed.email : undefined,
        isGuest: Boolean(parsed.isGuest),
        profileImage: parsed.profileImage || "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Fallback decoder for returning users who have a stored JWT from an earlier session
 * before `rummy_user` caching existed, if the backend is temporarily unreachable
 * (e.g. Render cold-start 502/503 or network timeout).
 */
function decodeJwtFallbackUser(token: string): User | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const jsonStr =
      typeof window !== "undefined" ? window.atob(padded) : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(jsonStr) as {
      userId?: string;
      username?: string;
      isGuest?: boolean;
      exp?: number;
    };
    if (!payload.userId || !payload.username) return null;
    return {
      id: payload.userId,
      username: payload.username,
      isGuest: Boolean(payload.isGuest),
      profileImage: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
        payload.username
      )}`,
    };
  } catch {
    return null;
  }
}

function persistSession(user: User, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_TOKEN_KEY, token);
    window.localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
}

function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_TOKEN_KEY);
    window.localStorage.removeItem(STORAGE_USER_KEY);
  } catch {
    // Ignore storage access errors
  }
}

let inFlightInitPromise: Promise<void> | null = null;
let lastValidatedToken: string | null = null;

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  hasHydrated: boolean;
  setUserSession: (user: User, token: string) => void;
  updateUser: (user: User, token?: string) => void;
  logout: () => void;
  initAuth: (forceRefresh?: boolean) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,
  hasHydrated: false,

  setUserSession: (user, token) => {
    persistSession(user, token);
    lastValidatedToken = token;
    set({
      user,
      token,
      isAuthenticated: true,
      isLoading: false,
      hasHydrated: true,
    });
  },

  updateUser: (user, token) => {
    const activeToken = token ?? get().token;
    if (activeToken) {
      persistSession(user, activeToken);
      lastValidatedToken = activeToken;
    } else if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
      } catch {}
    }
    set((prev) => ({
      user,
      token: activeToken ?? prev.token,
      isAuthenticated: true,
      isLoading: false,
      hasHydrated: true,
    }));
  },

  logout: () => {
    clearStoredSession();
    lastValidatedToken = null;
    inFlightInitPromise = null;
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      hasHydrated: true,
    });
  },

  initAuth: async (forceRefresh = false) => {
    if (typeof window === "undefined") return;

    const savedToken = window.localStorage.getItem(STORAGE_TOKEN_KEY);
    if (!savedToken) {
      lastValidatedToken = null;
      set({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
        hasHydrated: true,
      });
      return;
    }

    // Hydrate immediately from localStorage so returning users (guest or registered)
    // never see a flash of login/signup prompts on refresh or browser restart.
    const cachedUser =
      get().user || readStoredUser() || decodeJwtFallbackUser(savedToken);

    if (cachedUser) {
      set({
        user: cachedUser,
        token: savedToken,
        isAuthenticated: true,
        isLoading: false,
        hasHydrated: true,
      });
    } else {
      set({ token: savedToken, isLoading: true });
    }

    // Skip redundant /api/auth/me round-trip if this token was already verified in this tab
    if (!forceRefresh && lastValidatedToken === savedToken && get().isAuthenticated) {
      return;
    }

    if (inFlightInitPromise && !forceRefresh) {
      return inFlightInitPromise;
    }

    inFlightInitPromise = (async () => {
      try {
        const { user } = await api.getMe();
        // Ensure user didn't explicitly log out while request was in-flight
        if (window.localStorage.getItem(STORAGE_TOKEN_KEY) !== savedToken) {
          return;
        }
        persistSession(user, savedToken);
        lastValidatedToken = savedToken;
        set({
          user,
          token: savedToken,
          isAuthenticated: true,
          isLoading: false,
          hasHydrated: true,
        });
      } catch (err) {
        // ONLY clear stored session when the server explicitly rejects the token with 401 Unauthorized.
        // Never log users out on network timeouts, offline states, or Render cold-start 502/503 errors!
        if (err instanceof ApiError && err.status === 401) {
          clearStoredSession();
          lastValidatedToken = null;
          set({
            user: null,
            token: null,
            isAuthenticated: false,
            isLoading: false,
            hasHydrated: true,
          });
        } else {
          // Preserve persisted session across transient server/network failures
          const fallbackUser =
            get().user || readStoredUser() || decodeJwtFallbackUser(savedToken);
          set({
            user: fallbackUser,
            token: fallbackUser ? savedToken : null,
            isAuthenticated: Boolean(fallbackUser),
            isLoading: false,
            hasHydrated: true,
          });
        }
      } finally {
        inFlightInitPromise = null;
      }
    })();

    return inFlightInitPromise;
  },
}));
