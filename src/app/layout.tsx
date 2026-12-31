import type { Metadata } from "next";
import { Merriweather, Merriweather_Sans, Roboto_Condensed } from "next/font/google";
import { getTheme } from "@/lib/theme-server";
import { Tooltips } from "@/components/Tooltips";
import "./globals.css";

// The three families potomac24.com uses. next/font downloads them at build time and self-hosts them.
const sans = Merriweather_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-merriweather-sans", display: "swap" });
const serif = Merriweather({ subsets: ["latin", "latin-ext"], variable: "--font-merriweather", display: "swap" });
const condensed = Roboto_Condensed({ subsets: ["latin", "latin-ext"], variable: "--font-roboto-condensed", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Potomac24 | Community. Impact. Entrepreneurship", template: "%s · Potomac24 Portal" },
  description: "Submit press releases, images and video to the Potomac24 newsroom.",
  icons: {
    icon: [
      { url: "/p24-icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/p24-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/p24-apple-180.png",
  },
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme={await getTheme()} className={`${sans.variable} ${serif.variable} ${condensed.variable}`}>
      <body className="min-h-screen">
        {children}
        <Tooltips />
      </body>
    </html>
  );
}
