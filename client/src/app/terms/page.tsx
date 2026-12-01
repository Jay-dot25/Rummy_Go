import Link from "next/link";
import React from "react";
import BrandMark from "@/components/BrandMark";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service | RummyGo",
  description:
    "The rules that govern accounts, fair play, and acceptable use on RummyGo, the private-table Rummy platform.",
};

const SECTIONS: Array<{ title: string; body: string[] }> = [
  {
    title: "1. Acceptance of these terms",
    body: [
      "By accessing RummyGo you agree to these Terms of Service. If you do not agree, do not use the service. Guest play is subject to the same terms as registered accounts.",
    ],
  },
  {
    title: "2. What RummyGo is",
    body: [
      "RummyGo is a real-time multiplayer card platform for 13-Card Pool Rummy (101/201), Closed Joker Rummy, and 7-Card Least Count, with optional live video and audio provided through LiveKit.",
      "The service is a social games platform. It is not a gambling service, does not process wagers, and does not award cash prizes. Any play-money points have no monetary value and cannot be redeemed.",
    ],
  },
  {
    title: "3. Your account and guest sessions",
    body: [
      "You are responsible for activity that happens under your session. Keep your session token confidential. Guest accounts are ephemeral and may not persist match history, stats, or friends across devices.",
      "Usernames must not impersonate other people, contain unlawful content, or abuse profanity. We may rename accounts to enforce this.",
    ],
  },
  {
    title: "4. Fair play",
    body: [
      "Do not use bots, automation, memory inspection, packet replay, multiple accounts to collude, or any other client manipulation to gain an advantage. Card integrity is server-authoritative; attempts to desync or forge game state are grounds for immediate termination of the session.",
      "Collusion between players to dump hands or manipulate rankings is prohibited in all competitive scopes (global and friends leaderboards).",
      "Cheating undermines every table you play on. We void affected rounds and may suspend repeat offenders.",
    ],
  },
  {
    title: "5. Live video, audio, and conduct",
    body: [
      "Video and voice are on by default in private tables and can be muted or switched off locally at any time. You must not broadcast unlawful, harassing, hateful, or sexually explicit content.",
      "Room hosts may kick players from a waiting room. Host kicks do not affect match scoring once a round has started.",
      "Reactions and chat must be lawful and respectful. The Poker Face Meter processes camera frames locally on your device and shares only a coarse vibe label when you choose to send it.",
    ],
  },
  {
    title: "6. Content you share",
    body: [
      "Showdown Polaroid images are generated on your device from the live table view. You may download or share them; you are responsible for what you share and for any rights of the people depicted in your camera feed.",
      "Disposable room codes expire. Anyone with the code can join as a guest, so share it only with people you intend to play with.",
    ],
  },
  {
    title: "7. Availability and changes",
    body: [
      "RummyGo is provided as-is. We may rotate decks, retire modes, change rate limits, or take the service down for maintenance without notice. Planned match interruption caused by a server fault voids the affected round; points are not awarded for interrupted rounds.",
      "We may update these terms to reflect product changes. Continued use after an update means you accept the revised terms.",
    ],
  },
  {
    title: "8. Limitation of liability",
    body: [
      "To the maximum extent permitted by law, RummyGo and its operators are not liable for indirect or consequential damages, lost points, lost streaks, or interrupted matches arising from use of the service.",
    ],
  },
  {
    title: "9. Questions",
    body: [
      "Questions about these terms can be raised with the table host of the room you are in, or through the feedback channel in the app. These terms do not limit rights you may have under applicable consumer law.",
    ],
  },
];

export default function TermsPage() {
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
          Terms of Service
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
          <Link href="/privacy" className="text-brass-bright hover:text-brass underline underline-offset-2">
            Privacy Policy
          </Link>{" "}
          for how we handle your data.
        </p>
      </div>
    </div>
  );
}
