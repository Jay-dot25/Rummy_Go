"use client";

import {
  ArrowLeft,
  Globe,
  RefreshCw,
  Trophy,
  User as UserIcon,
  Users
} from "@/components/icons";
import Image from "next/image";
import BrandMark from "@/components/BrandMark";
import { SkeletonRows } from "@/components/Skeleton";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { useAuthStore } from "../../store/useAuthStore";
import {
  LeaderboardEntry,
  LeaderboardModeFilter,
  LeaderboardScope,
} from "../../types";

const MODE_FILTERS: Array<{ id: LeaderboardModeFilter; label: string }> = [
  { id: "ALL", label: "All Modes" },
  { id: "POOL_RUMMY", label: "13-Card Rummy" },
  { id: "CLOSED_JOKER", label: "Closed Joker" },
  { id: "LEAST_COUNT", label: "Least Count" },
];

function getRankBadge(rank: number): { label: string; className: string } {
  if (rank === 1) {
    return {
      label: "1st",
      className:
        "bg-brass/15 border-brass-deep/70 text-brass-bright",
    };
  }
  if (rank === 2) {
    return {
      label: "2nd",
      className: "bg-ink/10 border-ink/25 text-ink",
    };
  }
  if (rank === 3) {
    return {
      label: "3rd",
      className: "bg-brass-deep/35 border-brass-deep/50 text-brass-bright",
    };
  }
  return {
    label: `#${rank}`,
    className: "bg-surface border-line text-ink-muted",
  };
}

export default function LeaderboardPage() {
  const { user, isAuthenticated, initAuth } = useAuthStore();

  const [scope, setScope] = useState<LeaderboardScope>("global");
  const [mode, setMode] = useState<LeaderboardModeFilter>("ALL");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [needsAuthForFriends, setNeedsAuthForFriends] = useState<boolean>(false);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const fetchLeaderboard = useCallback(async () => {
    if (scope === "friends" && !isAuthenticated) {
      setNeedsAuthForFriends(true);
      setEntries([]);
      setLoading(false);
      setError(null);
      return;
    }

    setNeedsAuthForFriends(false);
    setLoading(true);
    setError(null);

    try {
      const res = await api.getLeaderboard(scope, mode);
      setEntries(res.leaderboard ?? []);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401 && scope === "friends") {
        setNeedsAuthForFriends(true);
        setEntries([]);
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to load leaderboard"
        );
      }
    } finally {
      setLoading(false);
    }
  }, [scope, mode, isAuthenticated]);

  useEffect(() => {
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  return (
    <div className="min-h-screen bg-canvas text-ink p-4 sm:p-8">
      <div className="max-w-5xl mx-auto">
        {/* Top Navigation Row */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brass-bright hover:text-brass-bright transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-2 border border-line text-ink hover:text-ink text-xs font-bold transition"
              >
                <UserIcon className="w-3.5 h-3.5 text-brass-bright" />
                <span>My Profile</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void fetchLeaderboard()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-2 border border-line text-ink hover:text-ink text-xs font-bold transition"
              title="Refresh Leaderboard"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Header Banner */}
        <div className="p-6 sm:p-8 rounded-3xl bg-brass border border-brass-deep/35 shadow-2xl mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-brass text-canvas flex items-center justify-center shadow-lg shadow-black/45 shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-brass-bright tracking-wide">
                  RummyGo Leaderboard
                </h1>
                <p className="text-xs sm:text-sm text-ink mt-0.5">
                  Top 50 players ranked by Wins, Win Rate, and Lowest Average Score
                </p>
              </div>
            </div>

            {/* Scope Tabs: Global | Friends Only */}
            <div className="inline-flex items-center p-1 rounded-2xl bg-canvas/90 border border-brass-deep/25 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setScope("global")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                  scope === "global"
                    ? "bg-brass text-canvas shadow"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Global</span>
              </button>
              <button
                type="button"
                onClick={() => setScope("friends")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                  scope === "friends"
                    ? "bg-brass text-canvas shadow"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Friends Only</span>
              </button>
            </div>
          </div>

          {/* Mode Filter Pills */}
          <div className="mt-5 pt-4 border-t border-ink/10 flex flex-wrap items-center gap-2">
            {MODE_FILTERS.map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                    active
                      ? "bg-brass/20 border-brass-bright text-brass-bright shadow-sm"
                      : "bg-canvas/75 border-line text-ink-muted hover:text-ink hover:border-line-strong"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Leaderboard Table Container */}
        <div className="p-4 sm:p-6 rounded-3xl bg-surface/80 border border-line shadow-2xl">
          {needsAuthForFriends ? (
            <div className="py-12 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-brass/15 border border-brass/40 text-brass-bright flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-ink">
                  Sign in to view Friends Leaderboard
                </h2>
                <p className="text-xs text-ink-muted max-w-sm mx-auto">
                  Compare your win rate, wins, and average score directly against your RummyGo friends.
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brass text-canvas font-black text-xs uppercase tracking-wider shadow"
              >
                Sign In / Continue as Guest
              </Link>
            </div>
          ) : error ? (
            <div className="py-10 text-center text-xs text-clay-bright bg-surface-2/30 border border-clay/30 rounded-2xl">
              {error}
            </div>
          ) : loading ? (
            <SkeletonRows rows={8} className="py-4" />
          ) : entries.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <BrandMark className="h-8 w-11 mx-auto opacity-80" />
              <h2 className="text-sm font-bold text-ink">
                No ranked matches yet
              </h2>
              <p className="text-xs text-ink-muted max-w-md mx-auto">
                {scope === "friends"
                  ? "Play a completed match with your friends to appear on the Friends Leaderboard!"
                  : "Complete a match in this mode to claim the #1 spot on the RummyGo Leaderboard!"}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-line text-[10px] sm:text-[11px] uppercase tracking-wider text-ink-muted">
                    <th className="py-3 pr-3 font-bold w-16">Rank</th>
                    <th className="py-3 px-3 font-bold">Player</th>
                    <th className="py-3 px-3 font-bold text-right">Wins</th>
                    <th className="py-3 px-3 font-bold text-right">Win Rate</th>
                    <th className="py-3 px-3 font-bold text-right">Avg Score</th>
                    <th className="py-3 pl-3 font-bold text-right">Matches</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {entries.map((row) => {
                    const isCurrentUser = Boolean(
                      user?.id && row.userId === user.id
                    );
                    const badge = getRankBadge(row.rank);
                    const avatarSrc =
                      row.profileImage ||
                      `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
                        row.username
                      )}`;

                    return (
                      <tr
                        key={row.userId}
                        className={`transition ${
                          isCurrentUser
                            ? "bg-brass/15 ring-1 ring-inset ring-brass/25"
                            : row.rank <= 3
                            ? "bg-canvas/65 hover:bg-canvas"
                            : "hover:bg-canvas/60"
                        }`}
                      >
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-full border text-xs font-black font-mono ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`relative w-8 h-8 rounded-full overflow-hidden border shrink-0 bg-canvas ${
                                isCurrentUser || row.rank === 1
                                  ? "border-brass-bright"
                                  : "border-line-strong"
                              }`}
                            >
                              <Image
                                src={avatarSrc}
                                alt={row.username}
                                fill
                                className="object-cover"
                              />
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`font-bold truncate ${
                                  isCurrentUser
                                    ? "text-brass-bright"
                                    : "text-ink"
                                }`}
                              >
                                {row.username}
                              </span>
                              {isCurrentUser && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-brass/25 border border-brass-bright/50 text-brass-bright text-[9px] font-black uppercase tracking-wider">
                                  You
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-black text-sage-bright">
                          {row.wins}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-bold text-brass-bright">
                          {row.winRate}%
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono text-steel-bright font-semibold">
                          {row.avgScore}
                        </td>
                        <td className="py-3 pl-3 whitespace-nowrap text-right font-mono text-ink-muted">
                          {row.matchesPlayed}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
