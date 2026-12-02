import type { Metadata, Viewport } from "next";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/500.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/fraunces/900.css";
import { DekkoSplash } from "../components/DekkoSplash";
import { GlobalSocialShell } from "../components/friends/GlobalSocialShell";
import { SiteFooter } from "../components/SiteFooter";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#101512",
};

export const metadata: Metadata = {
  title: "Dekko | 13-Card Indian Rummy with Live Video",
  description:
    "Play 13-card Pool 101 & Pool 201 Rummy, Closed Joker Rummy, and Least Count on Dekko in private tables with friends, live WebRTC video calling, and strict private card security.",
  manifest: "/manifest.json",
  openGraph: {
    title: "Dekko | 13-Card Indian Rummy with Live Video",
    description:
      "Play 13-card Pool 101 & Pool 201 Rummy, Closed Joker Rummy, and Least Count in private tables with friends, live WebRTC video calling, and strict private card security.",
    siteName: "Dekko",
    type: "website",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Dekko",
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
      <body className="bg-canvas text-ink min-h-[100dvh] antialiased">
        <DekkoSplash />
        <GlobalSocialShell />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
