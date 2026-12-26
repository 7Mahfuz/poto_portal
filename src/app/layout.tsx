import type { Metadata } from "next";
import localFont from "next/font/local";
import { getTheme } from "@/lib/theme-server";
import { Tooltips } from "@/components/Tooltips";
import "./globals.css";

const inter = localFont({
  src: [
    { path: "../fonts/Inter-Regular.ttf", weight: "400" },
    { path: "../fonts/Inter-Medium.ttf", weight: "500" },
    { path: "../fonts/Inter-SemiBold.ttf", weight: "600" },
    { path: "../fonts/Inter-Bold.ttf", weight: "700" },
  ],
  variable: "--font-inter",
  display: "swap",
});
const serif = localFont({
  src: [
    { path: "../fonts/SourceSerif4-Regular.ttf", weight: "400" },
    { path: "../fonts/SourceSerif4-Bold.ttf", weight: "700" },
  ],
  variable: "--font-serif4",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Potomac24 Partner Portal", template: "%s · Potomac24 Portal" },
  description: "Submit press releases, images and video to the Potomac24 newsroom.",
  icons: { icon: "/icon.png" },
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme={await getTheme()} className={`${inter.variable} ${serif.variable}`}>
      <body className="min-h-screen">
        {children}
        <Tooltips />
      </body>
    </html>
  );
}
