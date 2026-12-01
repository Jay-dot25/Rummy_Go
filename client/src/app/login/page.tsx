"use client";

import {
  ArrowRight,
  User as UserIcon
} from "@/components/icons";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import Skeleton from "@/components/Skeleton";
import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/";

  const { setUserSession } = useAuthStore();
  const [tab, setTab] = useState<"login" | "register" | "guest">("guest");

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.guestLogin({ displayName });
      setUserSession(res.user, res.token);
      router.push(redirect);
    } catch (err: any) {
      setError(err.message || "Guest login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login({ login: username, password });
      setUserSession(res.user, res.token);
      router.push(redirect);
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.register({ username, email, password });
      setUserSession(res.user, res.token);
      router.push(redirect);
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-3xl bg-surface/80 border border-brass-deep/30 shadow-2xl p-6 sm:p-8">
      {/* Brand Header */}
      <div className="flex flex-col items-center text-center mb-6">
        <BrandMark className="h-9 w-13 mb-2" />
        <h1 className="font-display text-3xl font-semibold text-brass-bright tracking-wide">RummyGo</h1>
        <p className="text-xs text-ink-muted mt-1">
          13-Card Pool Rummy with private cards &amp; live video calling
        </p>
      </div>

      {/* Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 bg-canvas p-1 rounded-xl mb-6 border border-line">
        <button
          onClick={() => { setTab("guest"); setError(null); }}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            tab === "guest"
              ? "bg-brass text-canvas shadow"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          Guest (Quick)
        </button>
        <button
          onClick={() => { setTab("login"); setError(null); }}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            tab === "login"
              ? "bg-brass text-canvas shadow"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          Log In
        </button>
        <button
          onClick={() => { setTab("register"); setError(null); }}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            tab === "register"
              ? "bg-brass text-canvas shadow"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          Sign Up
        </button>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-clay/20 border border-clay/50 text-clay-bright text-xs font-semibold text-center">
          {error}
        </div>
      )}

      {/* Tab 1: Guest Play */}
      {tab === "guest" && (
        <form onSubmit={handleGuestSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Display Name (Optional)
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="e.g. CardMaster"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={15}
                className="w-full bg-canvas border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-brass"
              />
              <UserIcon className="w-4 h-4 text-ink-muted absolute right-3.5 top-3" />
            </div>
            <p className="text-[11px] text-ink-muted mt-1">
              Enter as guest to play immediately without an email or password.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brass hover:bg-brass-bright text-canvas font-black text-xs uppercase tracking-wider transition shadow-lg shadow-black/45 flex items-center justify-center gap-2"
          >
            <span>{loading ? "Joining..." : "Play Now as Guest"}</span>
          </button>
        </form>
      )}

      {/* Tab 2: Login */}
      {tab === "login" && (
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Username or Email
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-canvas border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-brass"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-canvas border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-brass"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brass hover:bg-brass text-canvas font-black text-xs uppercase tracking-wider transition shadow-lg shadow-black/45 flex items-center justify-center gap-2"
          >
            <span>{loading ? "Logging In..." : "Log In"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Tab 3: Register */}
      {tab === "register" && (
        <form onSubmit={handleRegisterSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={20}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-canvas border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-brass"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-canvas border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-brass"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Password (min 6 characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-canvas border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-brass"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brass hover:bg-brass text-canvas font-black text-xs uppercase tracking-wider transition shadow-lg shadow-black/45 flex items-center justify-center gap-2"
          >
            <span>{loading ? "Creating Account..." : "Create Account"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      <div className="mt-6 text-center">
        <Link href="/rules" className="text-xs text-brass-bright/80 hover:text-brass-bright underline">
          Learn RummyGo 13-Card Pool Rules &amp; Scoring
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-canvas">
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-md" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
