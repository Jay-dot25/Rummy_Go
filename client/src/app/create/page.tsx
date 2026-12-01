"use client";

import {
  ArrowLeft,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Lock,
  Shield,
  Sparkles,
  Trophy,
  Unlock,
  Users,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  GAME_MODE_OPTIONS,
  formatDeckCountLabel,
  formatModeLabel,
  formatTableModeSubtitle,
  getDeckCountForPlayerCount,
} from "@/lib/gameModes";
import { useAuthStore } from "@/store/useAuthStore";
import { GameMode } from "@/types";

export default function CreateRoomPage() {
  const router = useRouter();
  const { user, isAuthenticated, initAuth } = useAuthStore();

  const [roomName, setRoomName] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [gameMode, setGameMode] = useState<GameMode>("POOL_RUMMY");
  const [targetPoints, setTargetPoints] = useState<101 | 201>(101);
  const [turnTimeLimitSeconds, setTurnTimeLimitSeconds] = useState(30);
  const [entryPoints, setEntryPoints] = useState(80);
  const [roomPassword, setRoomPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const deckCount = getDeckCountForPlayerCount(maxPlayers);
  const firstDropPts = targetPoints >= 201 ? 24 : 20;
  const middleDropPts = targetPoints >= 201 ? 48 : 40;
  const effectiveRoomName =
    roomName.trim() || `${user?.username || "Player"}'s Table`;

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);

    try {
      if (!isAuthenticated) {
        const guestRes = await api.guestLogin({ displayName: "HostPlayer" });
        useAuthStore.getState().setUserSession(guestRes.user, guestRes.token);
      }

      const currentUser = useAuthStore.getState().user;
      const res = await api.createRoom({
        roomName:
          roomName.trim() || `${currentUser?.username || "Player"}'s Room`,
        maxPlayers,
        gameMode,
        targetPoints,
        entryPoints,
        turnTimeLimitSeconds,
        password: roomPassword.trim() || undefined,
      });

      router.push(`/room/${res.room.roomCode}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create room");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950 via-zinc-950 to-black text-white flex flex-col">
      {/* Top Navigation Header */}
      <header className="w-full flex items-center justify-between px-4 sm:px-6 py-3.5 bg-zinc-950/80 backdrop-blur-md border-b border-zinc-800 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-amber-300 text-xs font-bold transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>

          <div className="flex items-center text-amber-400 font-black text-lg tracking-wide">
            <span className="mr-1.5">♠</span>
            <span className="font-serif-luxury text-[#f6e09e]">RummyGo</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {isAuthenticated && user ? (
            <span className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 font-semibold">
              Host: <strong className="text-amber-300">{user.username}</strong>
            </span>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold text-[11px]">
              Instant Guest Host Ready
            </span>
          )}
        </div>
      </header>

      {/* Full-Page Responsive 2-Column Builder */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10">
        {/* Page Heading */}
        <div className="mb-6 sm:mb-8">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-bold uppercase tracking-widest mb-2.5">
            <Sparkles className="w-3 h-3" />
            <span>Private Table Setup</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
            Create Private Rummy Room
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-2xl">
            Customize your mode, pool target, seats, timer, and optional password. An invite code and shareable link are generated instantly.
          </p>
        </div>

        <form
          onSubmit={handleCreateRoom}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
        >
          {/* LEFT COLUMN: Configuration Controls */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* Room Name & Seats Card */}
            <section className="rounded-3xl bg-zinc-900/75 border border-zinc-800/90 p-5 sm:p-6 shadow-xl space-y-5">
              <div>
                <label
                  htmlFor="create-room-name"
                  className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2"
                >
                  Room Name
                </label>
                <input
                  id="create-room-name"
                  type="text"
                  maxLength={40}
                  placeholder="e.g. Friday Night Rummy Club"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" />
                    <span>Max Players</span>
                  </label>
                  <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    {formatDeckCountLabel(deckCount)} ({deckCount * 53}{" "}
                    Cards)
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                  {[2, 3, 4, 5, 6].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setMaxPlayers(num)}
                      className={`py-2.5 rounded-xl text-sm font-black border transition ${
                        maxPlayers === num
                          ? "bg-amber-500 text-zinc-950 border-amber-300 shadow-lg shadow-amber-500/20"
                          : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white hover:border-zinc-700"
                      }`}
                    >
                      {num}P
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Game Mode & Pool Target Card */}
            <section className="rounded-3xl bg-zinc-900/75 border border-zinc-800/90 p-5 sm:p-6 shadow-xl space-y-5">
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2.5">
                  Game Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {GAME_MODE_OPTIONS.map((opt) => {
                    const active = gameMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGameMode(opt.id)}
                        className={`p-3.5 rounded-2xl border transition text-left flex flex-col justify-between gap-2 ${
                          active
                            ? "bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-500 text-zinc-950 border-amber-300 shadow-lg shadow-amber-500/20"
                            : "bg-zinc-950/90 text-zinc-200 border-zinc-800 hover:border-zinc-600 hover:bg-zinc-950"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-black leading-tight">
                            {opt.label}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              active
                                ? "bg-zinc-950/20 text-zinc-950"
                                : "bg-zinc-900 text-amber-300 border border-zinc-800"
                            }`}
                          >
                            {opt.handSize} Cards
                          </span>
                        </div>
                        <p
                          className={`text-[11px] leading-snug ${
                            active
                              ? "text-zinc-900/85 font-medium"
                              : "text-zinc-400"
                          }`}
                        >
                          {opt.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Pool Target</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {([101, 201] as const).map((pts) => {
                    const active = targetPoints === pts;
                    const fDrop = pts >= 201 ? 24 : 20;
                    const mDrop = pts >= 201 ? 48 : 40;
                    return (
                      <button
                        key={pts}
                        type="button"
                        onClick={() => setTargetPoints(pts)}
                        className={`p-3.5 rounded-2xl border transition text-left ${
                          active
                            ? "bg-amber-500/15 border-amber-400 text-white ring-1 ring-amber-400/50"
                            : "bg-zinc-950/90 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-black text-white">
                            {pts} Points Pool
                          </span>
                          {active && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950">
                              Selected
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-1">
                          Eliminated at {pts}+ pts
                          {gameMode !== "LEAST_COUNT" &&
                            ` • Drops ${fDrop}/${mDrop} pts`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Turn Timer, Entry Points & Optional Password Card */}
            <section className="rounded-3xl bg-zinc-900/75 border border-zinc-800/90 p-5 sm:p-6 shadow-xl space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Turn Timer</span>
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-2 gap-2">
                    {[20, 30, 45, 60].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTurnTimeLimitSeconds(sec)}
                        className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                          turnTimeLimitSeconds === sec
                            ? "bg-amber-500 text-zinc-950 border-amber-300 shadow"
                            : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white hover:border-zinc-700"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    <span>Entry Points</span>
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-2 gap-2">
                    {[80, 100, 160, 200].map((pts) => (
                      <button
                        key={pts}
                        type="button"
                        onClick={() => setEntryPoints(pts)}
                        className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                          entryPoints === pts
                            ? "bg-amber-500 text-zinc-950 border-amber-300 shadow"
                            : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white hover:border-zinc-700"
                        }`}
                      >
                        {pts} pts
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="create-room-password"
                  className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2 flex items-center gap-1.5"
                >
                  {roomPassword.trim() ? (
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                  <span>Password (Optional)</span>
                </label>
                <div className="relative">
                  <input
                    id="create-room-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Leave blank for open invite link"
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-4 pr-11 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 p-1 transition"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Live Table Summary Card + Prominent CTA */}
          <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 space-y-4">
            <div className="rounded-3xl bg-gradient-to-b from-zinc-900/95 via-zinc-900/90 to-emerald-950/50 border border-amber-500/35 p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-2 pb-4 border-b border-zinc-800">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    Live Table Summary
                  </span>
                  <h2 className="text-lg font-black text-white truncate mt-0.5">
                    {effectiveRoomName}
                  </h2>
                  <p className="text-xs text-emerald-300 font-semibold mt-0.5">
                    {formatTableModeSubtitle(gameMode, targetPoints)}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase shrink-0">
                  {maxPlayers} Seats
                </span>
              </div>

              {/* Key Configuration Breakdown */}
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Game Mode</span>
                  <strong className="text-white">
                    {formatModeLabel(gameMode)}
                  </strong>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Pool Target</span>
                  <strong className="text-amber-300">
                    {targetPoints} Points
                  </strong>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Table Capacity</span>
                  <strong className="text-white">
                    Up to {maxPlayers} Players ({deckCount}{" "}
                    {deckCount === 1 ? "Deck" : "Decks"})
                  </strong>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Turn Timer</span>
                  <strong className="text-white">
                    {turnTimeLimitSeconds} Seconds
                  </strong>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Entry Points</span>
                  <strong className="text-amber-300">
                    {entryPoints} Points
                  </strong>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-zinc-400">Access</span>
                  <strong
                    className={
                      roomPassword.trim()
                        ? "text-amber-300"
                        : "text-emerald-300"
                    }
                  >
                    {roomPassword.trim()
                      ? "Password Protected"
                      : "Open Invite Link"}
                  </strong>
                </div>
              </div>

              {/* Active Mode Rule Highlights */}
              <div className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-3.5 space-y-1.5 text-[11px] text-zinc-300">
                <div className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">
                  Active Rules Snapshot
                </div>
                {gameMode === "LEAST_COUNT" ? (
                  <p className="leading-relaxed">
                    7 cards each • Discard 1+ cards of the same rank • Match Open Card to skip drawing •{" "}
                    <strong className="text-emerald-300">
                      SHOW enabled at ≤ 5 pts
                    </strong>{" "}
                    (False Show +50).
                  </p>
                ) : gameMode === "CLOSED_JOKER" ? (
                  <p className="leading-relaxed">
                    13 cards • Wildcard Joker stays hidden until you verify a Pure Sequence while holding 13 cards • First Drop{" "}
                    <strong className="text-white">{firstDropPts} pts</strong> • Middle Drop{" "}
                    <strong className="text-white">{middleDropPts} pts</strong>.
                  </p>
                ) : (
                  <p className="leading-relaxed">
                    13 cards • Open Wildcard Joker • First Drop{" "}
                    <strong className="text-white">{firstDropPts} pts</strong> • Middle Drop{" "}
                    <strong className="text-white">{middleDropPts} pts</strong> • Max deadwood 80 pts.
                  </p>
                )}
              </div>

              {/* Included Table Features */}
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 px-1">
                <span className="inline-flex items-center gap-1">
                  <Video className="w-3.5 h-3.5 text-emerald-400" />
                  Live Video Ready
                </span>
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  Server-Secured Cards
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-600/20 border border-red-500/50 text-red-200 text-xs font-semibold text-center"
                >
                  {error}
                </div>
              )}

              {/* Primary CTA + Back Button */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-60 text-zinc-950 font-black text-sm uppercase tracking-wider transition shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{creating ? "Creating Table..." : "Create Table"}</span>
                </button>

                <Link
                  href="/"
                  className="w-full py-2.5 px-4 rounded-xl bg-zinc-800/80 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 text-xs font-bold uppercase tracking-wider transition flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Lobby</span>
                </Link>
              </div>
            </div>
          </aside>
        </form>
      </main>
    </div>
  );
}
