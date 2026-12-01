"use client";

import {
  ArrowLeft,
  BarChart3,
  Check,
  Edit3,
  History,
  RefreshCw,
  Save,
  Trophy,
  UserPlus,
  Users,
  X
} from "@/components/icons";
import Image from "next/image";
import Skeleton from "@/components/Skeleton";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { formatModeShortLabel } from "../../lib/gameModes";
import { useAuthStore } from "../../store/useAuthStore";
import { useFriendsStore } from "../../store/useFriendsStore";
import {
  GameMode,
  MatchHistoryItem,
  PlayerStatsResponse,
} from "../../types";

const AVATAR_PRESET_SEEDS = [
  "Ace",
  "Royal",
  "Joker",
  "Spades",
  "Ruby",
  "Gold",
  "Lucky",
  "Vegas",
];

const MODE_BREAKDOWN_CONFIG: Array<{
  mode: GameMode;
  label: string;
  accent: string;
  badgeClass: string;
}> = [
  {
    mode: "POOL_RUMMY",
    label: "13-Card Rummy",
    accent: "text-sage-bright",
    badgeClass: "bg-sage/15 border-sage/35 text-sage-bright",
  },
  {
    mode: "CLOSED_JOKER",
    label: "Closed Joker",
    accent: "text-brass-bright",
    badgeClass: "bg-brass/15 border-brass/35 text-brass-bright",
  },
  {
    mode: "LEAST_COUNT",
    label: "Least Count",
    accent: "text-steel-bright",
    badgeClass: "bg-steel/15 border-steel/35 text-steel-bright",
  },
];

function extractAvatarSeed(
  profileImage: string | undefined,
  fallback: string
): string {
  if (!profileImage) return fallback;
  try {
    const url = new URL(profileImage);
    const seed = url.searchParams.get("seed");
    return seed ? decodeURIComponent(seed) : fallback;
  } catch {
    return fallback;
  }
}

function formatPlacementBadge(placement: number, isWinner: boolean): {
  label: string;
  className: string;
} {
  if (isWinner || placement === 1) {
    return {
      label: "1st",
      className:
        "bg-brass/15 border-brass-deep/60 text-brass-bright",
    };
  }
  if (placement === 2) {
    return {
      label: "#2",
      className: "bg-ink/10 border-ink/25 text-ink",
    };
  }
  if (placement === 3) {
    return {
      label: "#3",
      className: "bg-brass-deep/30 border-brass-deep/40 text-brass-bright",
    };
  }
  return {
    label: `#${placement}`,
    className: "bg-surface border-line-strong text-ink-muted",
  };
}

function getModePillClass(mode: GameMode): string {
  if (mode === "CLOSED_JOKER") {
    return "bg-brass/15 border-brass/35 text-brass-bright";
  }
  if (mode === "LEAST_COUNT") {
    return "bg-steel/15 border-steel/35 text-steel-bright";
  }
  return "bg-sage/15 border-sage/35 text-sage-bright";
}

export default function ProfilePage() {
  const { user, isAuthenticated, isLoading, initAuth, updateUser } =
    useAuthStore();
  const {
    friends,
    pendingRequests,
    loading: refreshingFriends,
    fetchFriends,
    sendFriendRequest,
    respondFriendRequest,
  } = useFriendsStore();

  const [stats, setStats] = useState<PlayerStatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(false);
  const [legacyHistory, setLegacyHistory] = useState<MatchHistoryItem[]>([]);
  const [searchUsername, setSearchUsername] = useState("");
  const [message, setMessage] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);

  // Edit profile state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editUsername, setEditUsername] = useState("");
  const [editAvatarSeed, setEditAvatarSeed] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const showNotice = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setMessage({ text, tone });
    setTimeout(() => setMessage(null), 3500);
  }, []);

  const loadFriends = useCallback(() => {
    void fetchFriends();
  }, [fetchFriends]);

  const loadStatsAndHistory = useCallback(() => {
    setStatsLoading(true);
    api
      .getMyStats()
      .then((res) => setStats(res))
      .catch(() => {})
      .finally(() => setStatsLoading(false));

    api
      .getHistory()
      .then((res) => setLegacyHistory(res.history ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadFriends();
    loadStatsAndHistory();
    const interval = setInterval(loadFriends, 15000);
    return () => clearInterval(interval);
  }, [isAuthenticated, loadFriends, loadStatsAndHistory]);

  const startEditingProfile = () => {
    if (!user) return;
    setEditUsername(user.username);
    setEditAvatarSeed(extractAvatarSeed(user.profileImage, user.username));
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedName = editUsername.trim();
    const trimmedSeed = editAvatarSeed.trim() || trimmedName;

    if (trimmedName.length < 3 || trimmedName.length > 20) {
      showNotice("Username must be between 3 and 20 characters", "err");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        username: trimmedName,
        avatarSeed: trimmedSeed,
      });
      updateUser(res.user, res.token);
      setIsEditingProfile(false);
      showNotice("Profile updated successfully!", "ok");
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : "Failed to update profile",
        "err"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchUsername.trim()) return;
    try {
      await sendFriendRequest(searchUsername.trim());
      showNotice(`Friend request sent to ${searchUsername.trim()}!`, "ok");
      setSearchUsername("");
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : "Failed to send friend request",
        "err"
      );
    }
  };

  const handleRespond = async (
    requestId: string,
    action: "ACCEPT" | "REJECT"
  ) => {
    try {
      await respondFriendRequest(
        requestId,
        action === "REJECT" ? "DECLINE" : "ACCEPT"
      );
      showNotice(
        action === "ACCEPT"
          ? "Friend request accepted!"
          : "Friend request declined.",
        "ok"
      );
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : "Failed to respond to request",
        "err"
      );
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <div className="max-w-3xl mx-auto p-5 sm:p-8 space-y-5" role="status" aria-label="Loading profile">
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-56" />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
          <Skeleton className="h-44" />
          <Skeleton className="h-32" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-ink p-4">
        <p className="text-sm text-ink-muted mb-4">
          Please log in to view your profile, analytics, and friends.
        </p>
        <Link
          href="/login"
          className="px-6 py-2.5 rounded-xl bg-brass text-canvas font-bold text-xs uppercase"
        >
          Go to Login
        </Link>
      </div>
    );
  }

  const totalMatches = stats?.matchesPlayed ?? legacyHistory.length;
  const wins =
    stats?.wins ?? legacyHistory.filter((h) => Boolean(h?.isWinner)).length;
  const winRate =
    stats?.winRate ??
    (totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0);
  const avgScore = stats?.avgScore ?? 0;
  const recentMatches = stats?.recentMatches ?? [];

  const previewAvatarUrl = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
    editAvatarSeed.trim() || editUsername.trim() || user.username
  )}`;

  const sortedFriends = [...friends].sort(
    (a, b) => Number(b.isOnline) - Number(a.isOnline)
  );

  return (
    <div className="min-h-screen bg-canvas text-ink p-4 sm:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brass-bright hover:text-brass-bright transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>

          <Link
            href="/leaderboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brass/15 hover:bg-brass/25 border border-brass/40 text-brass-bright text-xs font-bold transition"
          >
            <Trophy className="w-3.5 h-3.5 text-brass-bright" />
            <span>View Leaderboard</span>
          </Link>
        </div>

        {/* Profile Card */}
        <div className="p-6 rounded-3xl bg-surface/80 border border-brass-deep/30 shadow-2xl mb-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-brass shadow-xl shrink-0">
              <Image
                src={
                  user.profileImage ||
                  `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
                    user.username
                  )}`
                }
                alt={user.username}
                fill
                className="object-cover"
              />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2 mb-1 flex-wrap">
                <h1 className="text-2xl font-black text-ink">
                  {user.username}
                </h1>
                <span className="text-[10px] bg-brass/20 text-brass-bright font-bold px-2 py-0.5 rounded-full border border-brass-deep/30">
                  {user.isGuest ? "Guest Player" : "Registered User"}
                </span>
              </div>
              <p className="text-xs text-ink-muted mb-3">
                {user.email || "No email linked (guest account)"}
              </p>
              {!isEditingProfile && (
                <button
                  type="button"
                  onClick={startEditingProfile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-2 hover:bg-surface-3 text-xs font-bold text-brass-bright border border-brass-deep/30 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Profile &amp; Avatar</span>
                </button>
              )}
            </div>
          </div>

          {/* Inline Edit Profile Panel */}
          {isEditingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-6 pt-5 border-t border-line space-y-4"
            >
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-sage shrink-0 bg-canvas">
                  <Image
                    src={previewAvatarUrl}
                    alt="Avatar Preview"
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted uppercase tracking-wider mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      minLength={3}
                      maxLength={20}
                      required
                      className="w-full bg-canvas border border-line-strong rounded-xl px-3 py-2 text-xs text-ink focus:outline-none focus:border-brass"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-ink-muted uppercase tracking-wider mb-1">
                      Avatar Seed
                    </label>
                    <input
                      type="text"
                      value={editAvatarSeed}
                      onChange={(e) => setEditAvatarSeed(e.target.value)}
                      maxLength={40}
                      placeholder="Any word or seed"
                      className="w-full bg-canvas border border-line-strong rounded-xl px-3 py-2 text-xs text-ink focus:outline-none focus:border-brass"
                    />
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-[10px] font-bold text-ink-muted uppercase tracking-wider mb-1.5">
                  Quick Avatar Presets
                </span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_PRESET_SEEDS.map((seed) => (
                    <button
                      key={seed}
                      type="button"
                      onClick={() => setEditAvatarSeed(seed)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                        editAvatarSeed === seed
                          ? "bg-brass text-canvas border-brass font-bold"
                          : "bg-canvas text-ink border-line hover:border-line-strong"
                      }`}
                    >
                      {seed}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="px-4 py-2 rounded-xl bg-surface-2 hover:bg-surface-3 text-ink text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 rounded-xl bg-brass hover:bg-brass text-canvas text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingProfile ? "Saving..." : "Save Profile"}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Player Analytics Summary Grid + Per-Mode Breakdown */}
        <div className="p-6 rounded-3xl bg-surface/75 border border-brass-deep/25 shadow-2xl mb-6 space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-brass-bright uppercase tracking-wider">
              <BarChart3 className="w-4 h-4" />
              <span>Player Analytics</span>
            </div>
            <button
              type="button"
              onClick={loadStatsAndHistory}
              disabled={statsLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-canvas hover:bg-surface-2 border border-line text-[10px] font-semibold text-ink-muted hover:text-ink transition"
            >
              <RefreshCw
                className={`w-3 h-3 ${statsLoading ? "animate-spin" : ""}`}
              />
              <span>Refresh Stats</span>
            </button>
          </div>

          {/* 4-Card Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-canvas/90 border border-brass/25">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                Win Rate
              </div>
              <div className="text-2xl font-black font-mono text-brass-bright">
                {winRate}%
              </div>
              <div className="text-[10px] text-ink-muted mt-0.5">
                Across all modes
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-canvas/90 border border-line">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                Total Matches
              </div>
              <div className="text-2xl font-black font-mono text-ink">
                {totalMatches}
              </div>
              <div className="text-[10px] text-ink-muted mt-0.5">
                Completed games
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-canvas/90 border border-sage/25">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                Wins
              </div>
              <div className="text-2xl font-black font-mono text-sage-bright">
                {wins}
              </div>
              <div className="text-[10px] text-ink-muted mt-0.5">
                1st place finishes
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-canvas/90 border border-line">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                Avg Score
              </div>
              <div className="text-2xl font-black font-mono text-steel-bright">
                {avgScore}
              </div>
              <div className="text-[10px] text-ink-muted mt-0.5">
                Lower is better
              </div>
            </div>
          </div>

          {/* Extra Analytics Pills (Best Least Count, Drops, False Shows) */}
          {stats && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-canvas border border-line text-ink font-mono">
                Best Least Count:{" "}
                <strong className="text-sage-bright">
                  {stats.bestLeastCountScore !== null
                    ? `${stats.bestLeastCountScore} pts`
                    : "N/A"}
                </strong>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-canvas border border-line text-ink font-mono">
                Drops:{" "}
                <strong className="text-brass-bright">{stats.totalDrops}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-canvas border border-line text-ink font-mono">
                False Shows:{" "}
                <strong className="text-clay-bright">
                  {stats.totalFalseShows}
                </strong>
              </span>
            </div>
          )}

          {/* Mode Breakdown Pills */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              Mode Breakdown
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {MODE_BREAKDOWN_CONFIG.map(({ mode, label, accent, badgeClass }) => {
                const m = stats?.byMode?.[mode] ?? {
                  matchesPlayed: 0,
                  wins: 0,
                  winRate: 0,
                  avgScore: 0,
                  bestScore: null,
                };
                return (
                  <div
                    key={mode}
                    className="p-3.5 rounded-2xl bg-canvas/85 border border-line flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider ${badgeClass}`}
                      >
                        {label}
                      </span>
                      <span className={`text-xs font-mono font-bold ${accent}`}>
                        {m.winRate}% WR
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono">
                      <span>
                        <strong className="text-ink">{m.matchesPlayed}</strong>{" "}
                        played •{" "}
                        <strong className="text-sage-bright">{m.wins}</strong> W
                      </span>
                      <span>
                        Avg <strong className="text-ink">{m.avgScore}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Message Banner */}
        {message && (
          <div
            className={`mb-6 p-3 rounded-xl text-xs font-semibold text-center border ${
              message.tone === "err"
                ? "bg-clay/20 border-clay/40 text-clay-bright"
                : "bg-brass/20 border-brass-deep/40 text-brass-bright"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Recent Matches Table (Full Width) */}
        <div className="p-6 rounded-3xl bg-surface/75 border border-line shadow-xl mb-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 text-xs font-bold text-brass-bright uppercase tracking-wider">
              <History className="w-4 h-4" />
              <span>Recent Matches</span>
            </div>
            <span className="text-[11px] text-ink-muted font-mono">
              Last {recentMatches.length} of 20
            </span>
          </div>

          {recentMatches.length > 0 ? (
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-[10px] uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 pr-3 font-bold">Date</th>
                    <th className="py-2.5 px-3 font-bold">Game Mode</th>
                    <th className="py-2.5 px-3 font-bold">Pool</th>
                    <th className="py-2.5 px-3 font-bold">Placement</th>
                    <th className="py-2.5 px-3 font-bold text-right">
                      Final Score
                    </th>
                    <th className="py-2.5 pl-3 font-bold">Players</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {recentMatches.map((m) => {
                    const place = formatPlacementBadge(m.placement, m.isWinner);
                    const dateLabel = m.createdAt
                      ? new Date(m.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "Recent";
                    const playerNames =
                      m.players.length > 0
                        ? m.players.map((p) => p.username).join(", ")
                        : m.opponents.map((p) => p.username).join(", ") ||
                          user.username;

                    return (
                      <tr
                        key={m.matchId}
                        className="hover:bg-canvas/60 transition"
                      >
                        <td className="py-3 pr-3 whitespace-nowrap text-ink font-mono text-[11px]">
                          {dateLabel}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${getModePillClass(
                              m.gameMode
                            )}`}
                          >
                            {formatModeShortLabel(m.gameMode)}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono text-brass-bright font-semibold">
                          Pool {m.targetPoints}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-black ${place.className}`}
                          >
                            {place.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-bold">
                          <span
                            className={
                              m.isWinner ? "text-sage-bright" : "text-ink"
                            }
                          >
                            {m.finalScore} pts
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-ink max-w-[240px] truncate">
                          {playerNames}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : legacyHistory.length > 0 ? (
            <div className="space-y-2.5">
              {legacyHistory.map((item) => {
                const roomTitle = item.game?.room?.roomName ?? "Rummy Table";
                const dateLabel = item.createdAt
                  ? new Date(item.createdAt).toLocaleDateString()
                  : "Recent";
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-canvas border border-line flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="text-ink font-bold">{roomTitle}</div>
                      <span className="text-[10px] text-ink-muted">
                        {dateLabel}
                      </span>
                    </div>
                    <div className="text-right font-mono">
                      <div
                        className={`font-bold ${
                          item.isWinner ? "text-sage-bright" : "text-clay-bright"
                        }`}
                      >
                        {item.isWinner ? "0 pts (Win)" : `+${item.points} pts`}
                      </div>
                      <span className="text-[10px] text-ink-muted">
                        {item.hasDropped ? "Dropped" : "Finished"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-muted py-8 text-center">
              No completed matches yet. Finish a game to see your analytics &amp;
              match history here!
            </p>
          )}
        </div>

        {/* Friends & Connections Section */}
        <div className="p-6 rounded-3xl bg-surface/75 border border-line shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-xs font-bold text-brass-bright uppercase tracking-wider">
              <Users className="w-4 h-4" />
              <span>Friends &amp; Connections</span>
            </div>
            <button
              type="button"
              onClick={loadFriends}
              disabled={refreshingFriends}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-canvas hover:bg-surface-2 border border-line text-[10px] font-semibold text-ink-muted hover:text-ink transition"
              title="Refresh online status"
            >
              <RefreshCw
                className={`w-3 h-3 ${refreshingFriends ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>

          {/* Add Friend Input */}
          <form onSubmit={handleSendRequest} className="flex gap-2 mb-4">
            <input
              type="text"
              placeholder="Enter exact username"
              value={searchUsername}
              onChange={(e) => setSearchUsername(e.target.value)}
              className="flex-1 bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-ink focus:outline-none focus:border-brass"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-brass text-canvas font-bold text-xs flex items-center gap-1 hover:bg-brass transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          {/* Pending Requests */}
          {pendingRequests.length > 0 && (
            <div className="mb-4">
              <span className="text-[11px] font-bold text-ink-muted uppercase tracking-wider mb-2 block">
                Pending Friend Requests ({pendingRequests.length})
              </span>
              <div className="space-y-2">
                {pendingRequests.map((req) => {
                  const senderName = req.sender?.username ?? "Unknown player";
                  return (
                    <div
                      key={req.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-canvas border border-line text-xs"
                    >
                      <span className="text-ink font-medium">
                        {senderName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRespond(req.id, "ACCEPT")}
                          className="p-1.5 rounded-lg bg-sage/30 text-sage-bright hover:bg-sage/50"
                          aria-label={`Accept ${senderName}`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespond(req.id, "REJECT")}
                          className="p-1.5 rounded-lg bg-clay/30 text-clay-bright hover:bg-clay/50"
                          aria-label={`Reject ${senderName}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Friends List */}
          <div>
            <span className="text-[11px] font-bold text-ink-muted uppercase tracking-wider mb-2 block">
              Friends List ({sortedFriends.length})
            </span>
            {sortedFriends.length === 0 ? (
              <p className="text-xs text-ink-muted py-4 text-center">
                No friends added yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sortedFriends.map((f) => {
                  const friendName = f.friendUser?.username ?? "Unknown player";
                  const online = Boolean(f.isOnline);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-canvas border border-line text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            online
                              ? "bg-sage shadow-[0_0_8px_rgba(0,0,0,0.45)]"
                              : "bg-surface-3"
                          }`}
                        />
                        <span className="text-ink font-medium truncate">
                          {friendName}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          online
                            ? "bg-sage/15 text-sage-bright border-sage/30"
                            : "bg-surface text-ink-muted border-line"
                        }`}
                      >
                        {online ? "Online" : "Offline"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
