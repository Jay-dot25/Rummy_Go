import Link from "next/link";
import React from "react";
import BrandMark from "@/components/BrandMark";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | RummyGo",
  description:
    "What RummyGo collects, what stays on your device, and the choices you have about your data.",
};

const SECTIONS: Array<{ title: string; body: string[] }> = [
  {
    title: "1. What we collect",
    body: [
      "Account data: username, password hash (never a plain password), optional avatar seed or profile image, guest display name, and whether the account is a guest.",
      "Game data: rooms you create or join, rounds played, declarations, drops, false shows, pool scores, match history, leaderboard aggregates, and friend connections and presence.",
      "Technical data: connection metadata needed to run live video and real-time play (LiveKit session identifiers, socket session, basic device/browser characteristics), and rate-limit counters.",
    ],
  },
  {
    title: "2. What stays on your device",
    body: [
      "The Poker Face Meter performs on-device camera analysis in your browser. Raw camera frames are not uploaded. If you enable Share Vibe, only a coarse vibe label and confidence value are sent to the room.",
      "Showdown Polaroid renders locally on your device. Nothing is uploaded when you download an image; if you use the share sheet, your OS decides what leaves the device.",
      "Card faces for your own hand are delivered to your client only. Rivals receive card counts and public discard information, never your cards.",
    ],
  },
  {
    title: "3. How we use it",
    body: [
      "To run matches: dealing, scoring, drop penalties, pool elimination, match history, and leaderboards.",
      "To power social features: friends, presence, invites, and notifications inside the app.",
      "To keep the table fair: abuse detection on rate limits and reporting of impossible game actions.",
      "We do not sell personal data, and we do not run third-party advertising trackers.",
    ],
  },
  {
    title: "4. Third parties",
    body: [
      "LiveKit Cloud carries real-time audio and video for the tables you join. Your media is processed under LiveKit's terms and infrastructure; we do not archive your video or audio streams.",
      "Avatar images may be rendered through a procedural avatar generator when you have not uploaded your own. The seed is derived from your username; no face data is involved.",
      "Fonts and static assets are served with the app. No advertising or analytics SDKs are bundled.",
    ],
  },
  {
    title: "5. Retention",
    body: [
      "Guest accounts and their history may be discarded periodically. Registered account history, stats, and leaderboard rows persist until you ask for deletion.",
      "Room codes are single-table and short-lived; room metadata expires with the table.",
    ],
  },
  {
    title: "6. Your choices",
    body: [
      "You can play as a guest with a temporary identity instead of registering.",
      "You can revoke camera and microphone permissions at the browser or OS level at any time; the table remains playable voicelessly and facelessly.",
      "You can request account deletion from the profile page; deletion removes your profile, friends graph, and personal history. Aggregated leaderboard rows may be retained in anonymized form.",
    ],
  },
  {
    title: "7. Security",
    body: [
      "Dealing and scoring are server-authoritative. Passwords are stored as hashes. Transport is encrypted in transit in production deployments.",
      "No system is perfectly secure; if you suspect account misuse, stop using the account and contact the host of your current table or the app feedback channel immediately.",
    ],
  },
  {
    title: "8. Children",
    body: [
      "RummyGo is a general-audience game and is not directed at children under 13. Guest rooms should be supervised by a parent or guardian where applicable.",
    ],
  },
  {
    title: "9. Changes and contact",
    body: [
      "We may update this policy as the product evolves. The date above shows the latest revision. Material changes will be called out in the app.",
      "Questions about your data can be raised through the feedback channel in the app, referencing your username.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-brass-bright hover:text-brass transition-colors"
        >
          <BrandMark className="h-4 w-6" />
          RummyGo
        </Link>

        <h1 className="font-display font-semibold text-3xl sm:text-4xl text-ink tracking-tight mt-5">
          Privacy Policy
        </h1>
        <p className="text-xs text-ink-muted mt-2">Last updated: 27 November 2026</p>

        <div className="mt-6 space-y-6">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="text-sm font-black uppercase tracking-wider text-brass-bright">
                {section.title}
              </h2>
              {section.body.map((paragraph, i) => (
                <p key={i} className="text-sm text-ink-muted leading-relaxed mt-1.5">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>

        <p className="text-[11px] text-ink-muted border-t border-line mt-8 pt-4">
          See also the{" "}
          <Link href="/terms" className="text-brass-bright hover:text-brass underline underline-offset-2">
            Terms of Service
          </Link>{" "}
          for acceptable use and fair play rules.
        </p>
      </div>
    </div>
  );
}
