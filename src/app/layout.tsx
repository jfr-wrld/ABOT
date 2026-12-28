import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Saira_Semi_Condensed } from "next/font/google";
import localFont from "next/font/local";
import { Suspense } from "react";
import "./globals.css";
import { CoachFab } from "@/components/layout/CoachFab";
import { BottomNav } from "@/components/layout/BottomNav";
import { StoreHydrator } from "@/components/layout/StoreHydrator";
import { TabNotice } from "@/components/layout/TabNotice";
import { GetAppSheet } from "@/components/get-app/GetAppSheet";
import { UpdateCenter } from "@/components/update/UpdateCenter";
import { ScrollMemory } from "@/components/navigation/ScrollMemory";
import { DynamicIsland } from "@/components/layout/DynamicIsland";
import { SplashScreen } from "@/components/animations/SplashScreen";
import { StorageAlert } from "@/components/layout/StorageAlert";
import { AccountSwitchDialog } from "@/components/settings/AccountSwitchDialog";
import { PageTransition } from "@/components/animations/PageTransition";
import { MotionProvider } from "@/components/animations/MotionProvider";
import { MotionFeatures } from "@/components/animations/MotionFeatures";
import { SignInReturn } from "@/components/sync/SignInReturn";
import { NativeShell } from "@/components/layout/NativeShell";
import { AutoGym } from "@/components/layout/AutoGym";
import { THEME_SCRIPT, ThemeController } from "@/components/layout/ThemeController";
import { EffectsController } from "@/components/layout/EffectsController";
import { AppearanceController } from "@/components/layout/AppearanceController";
import { LangAttr } from "@/components/layout/LangAttr";
import { LoadingStatus } from "@/components/ui/Loading";
import { AudioUnlock } from "@/components/layout/AudioUnlock";
import { EntitlementsProvider } from "@/components/paywall/EntitlementsProvider";
import { RemoteConfigLoader } from "@/components/remote/RemoteConfigLoader";
import { WebAnalytics } from "@/components/layout/WebAnalytics";
import { VisitCounter } from "@/components/layout/VisitCounter";

// next/font downloads both families at build time and serves them from this app,
// so the browser never calls Google: the zero-network rule still holds.
const sans = Plus_Jakarta_Sans({ variable: "--font-sans-face", subsets: ["latin"], display: "swap" });
// Saira Semi Condensed for every figure (kg, reps, timers): narrow and firm like a gym
// scoreboard, so "102.5" fits a set cell and reads at a glance between sets.
const numbers = Saira_Semi_Condensed({ variable: "--font-numbers", subsets: ["latin"], weight: ["500", "600", "700"], display: "swap" });
// JetBrains Mono stays only for the story cards that print receipts.
const mono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], display: "swap", preload: false });
// Story Studio's theme faces (src/fonts, OFL): declared on every page but not preloaded, so a
// phone downloads one only when a story card draws with it. next/font needs literal options.
const anton = localFont({ src: "../fonts/anton-latin.woff2", variable: "--font-anton", weight: "400", display: "swap", preload: false });
const fraunces = localFont({ src: "../fonts/fraunces-latin.woff2", variable: "--font-fraunces", weight: "400 900", display: "swap", preload: false });
const silkscreen = localFont({
  src: [
    { path: "../fonts/silkscreen-400-latin.woff2", weight: "400" },
    { path: "../fonts/silkscreen-700-latin.woff2", weight: "700" },
  ],
  variable: "--font-silkscreen",
  display: "swap",
  preload: false,
});
const grotesk = localFont({ src: "../fonts/space-grotesk-latin.woff2", variable: "--font-space-grotesk", weight: "400 700", display: "swap", preload: false });
const vt323 = localFont({ src: "../fonts/vt323-latin.woff2", variable: "--font-vt323", weight: "400", display: "swap", preload: false });
const storyFaces = [anton, fraunces, silkscreen, grotesk, vt323].map((f) => f.variable).join(" ");

// Takes the content value, or the whole tag Search Console shows if that was pasted instead.
const rawVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim() ?? "";
const googleSiteVerification = rawVerification.match(/content=["']([^"']+)["']/)?.[1] ?? rawVerification;

export const metadata: Metadata = {
  title: "ABOT",
  description: "Log sets, rest, and progress for strength training.",
  // Added to the iPhone Home Screen, ABOT opens full screen with its own name.
  appleWebApp: { capable: true, title: "ABOT", statusBarStyle: "black-translucent" },
  // A static file: the web build (cacheComponents) and the Android export (output: export)
  // disagree on how a manifest route is configured.
  manifest: "/manifest.webmanifest",
  // Search Console ownership of the web domain, which Google's OAuth branding check requires.
  // The value is the content of Google's HTML tag; it is public, not a secret.
  ...(googleSiteVerification && { verification: { google: googleSiteVerification } }),
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${sans.variable} ${numbers.variable} ${mono.variable} ${storyFaces} h-full antialiased`}>
      <head>
        {/* Theme before the first paint, so a light page never flashes dark. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <MotionFeatures>
          <ThemeController />
          <EffectsController />
          <AppearanceController />
          <LangAttr />
          <AudioUnlock />
          <RemoteConfigLoader />
          <EntitlementsProvider />
          <MotionProvider>
            <StoreHydrator />
            <TabNotice />
            <SplashScreen />
            <DynamicIsland />
            <UpdateCenter />
            <GetAppSheet />
            <AccountSwitchDialog />
            <ScrollMemory />
            <NativeShell />
            <AutoGym />
            {/* Edge-to-edge on Android: a solid strip behind the status bar, content starts below it. */}
            <div aria-hidden="true" className="fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-bg" />
            <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col pt-[env(safe-area-inset-top)] pb-[calc(var(--dock-h,96px)+var(--live-bar,0px)+env(safe-area-inset-bottom))]">
              <StorageAlert />
              <Suspense fallback={<LoadingStatus />}>
                <PageTransition>{children}</PageTransition>
              </Suspense>
            </div>
            <BottomNav />
            <Suspense fallback={null}><CoachFab /></Suspense>
            <SignInReturn />
            {/* Web build only: the APK leaves both out entirely (next.config.ts sets the flag). They
                read the search params, which a prerendered page only has in the browser. Vercel Web
                Analytics also needs a build on Vercel: /_vercel/insights exists only there. */}
            {process.env.ABOT_WEB_ANALYTICS === "1" && (
              <Suspense fallback={null}>
                {process.env.VERCEL && <WebAnalytics />}
                <VisitCounter />
              </Suspense>
            )}
          </MotionProvider>
        </MotionFeatures>
      </body>
    </html>
  );
}
