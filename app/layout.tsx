import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { Toaster } from "sonner";
import { SEASON } from "@/lib/season";
import "./globals.css";

const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "800", "900"],
  style: ["normal", "italic"],
  variable: "--font-barlow",
  display: "swap",
});

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: `BCL – ${SEASON.name} · ${SEASON.season}`, template: `%s · BCL ${SEASON.season}` },
  description: `${SEASON.name} ${SEASON.season}: fixtures, points table, teams, live scores and the live player auction.`,
};

export const viewport: Viewport = { themeColor: "#340f78" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The splash script sets data-splash on <html> before hydration.
    <html lang="en" className={`${barlow.variable} ${inter.variable}`} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
