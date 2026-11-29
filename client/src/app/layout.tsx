import type { Metadata, Viewport } from "next";
import { GlobalSocialShell } from "../components/friends/GlobalSocialShell";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#052619",
};

export const metadata: Metadata = {
  title: "RummyGo | 13-Card Indian Rummy with Live Video",
  description:
    "Play 13-card Pool 101 & Pool 201 Rummy, Closed Joker Rummy, and Least Count on RummyGo in private tables with friends, live WebRTC video calling, and strict private card security.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "RummyGo",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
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
