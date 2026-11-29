import type { Metadata } from "next";
import { GlobalSocialShell } from "../components/friends/GlobalSocialShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "RummyGo | 13-Card Indian Rummy with Live Video",
  description:
    "Play 13-card Pool 101 & Pool 201 Rummy on RummyGo in private tables with friends, live WebRTC video calling, and strict private card security.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-zinc-950 text-white min-h-[100dvh] antialiased">
        <GlobalSocialShell />
        {children}
      </body>
    </html>
  );
}
