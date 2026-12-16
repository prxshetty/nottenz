import type { Metadata } from "next";
import { Inter, Press_Start_2P, VT323 } from "next/font/google";
import "./globals.css";

const pressStart = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-press" });
const vt323 = VT323({ weight: "400", subsets: ["latin"], variable: "--font-vt323" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "NOTTENZ. prove it.",
  description: "Think you're him? Prove it. Compare Valorant players and get absolutely cooked.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${pressStart.variable} ${vt323.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-ink text-zinc-100 antialiased">{children}</body>
    </html>
  );
}
