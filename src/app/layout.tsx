import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Sans_Arabic, Jost } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  // 400 و600 و700 بس (font-medium نادر وبيطلع 400). docs/perf-2026-12.md
  weight: ["400", "600", "700"],
});

const jost = Jost({
  variable: "--font-jost",
  // خط متغيّر: ملف واحد لكل الأوزان بدل أربعة
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ميكاسا",
  description: "نظام المخزون والجرد لميكاسا",
  // آيفون: الأيقونة واسم التطبيق لما ينضاف للشاشة الرئيسية (Web Push بالآيفون بس هيك)
  appleWebApp: { capable: true, title: "ميكاسا", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#FAFAF8",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      translate="no"
      className={`${plexArabic.variable} ${jost.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        {/* قياس السرعة الحقيقي من الجوالات (Vercel، مجاني بحد) */}
        <SpeedInsights />
      </body>
    </html>
  );
}
