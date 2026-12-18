import type { Metadata } from "next";
import { Inter, Press_Start_2P, VT323 } from "next/font/google";
import "./globals.css";

const pressStart = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-press" });
const vt323 = VT323({ weight: "400", subsets: ["latin"], variable: "--font-vt323" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Nottenz",
  description: "Compare Valorant player stats.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${pressStart.variable} ${vt323.variable} ${inter.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=null;try{t=localStorage.getItem("nottenz-theme")}catch(e){}if(t==="light"||(t==null&&window.matchMedia("(prefers-color-scheme: light)").matches))document.documentElement.dataset.theme="light"}catch(e){}})()`,
          }}
        />
      </head>
      <body className="min-h-screen bg-ink text-zinc-100 antialiased">{children}</body>
    </html>
  );
}
