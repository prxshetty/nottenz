"use client";

import { useState, type ReactNode } from "react";

export default function ResultTabs({ overview, details }: { overview: ReactNode; details: ReactNode }) {
  const [tab, setTab] = useState<"overview" | "details">("overview");
  const btn = (active: boolean) =>
    `flex-1 py-3 text-sm font-bold tracking-[0.25em] transition-colors border-b-2 -mb-px ${
      active ? "border-valorant text-white" : "border-transparent text-zinc-500 hover:text-zinc-200"
    }`;
  return (
    <div className="mt-10">
      <div className="flex border-b border-line" role="tablist" aria-label="Result views">
        <button type="button" role="tab" aria-selected={tab === "overview"} className={btn(tab === "overview")} onClick={() => setTab("overview")}>
          OVERVIEW
        </button>
        <button type="button" role="tab" aria-selected={tab === "details"} className={btn(tab === "details")} onClick={() => setTab("details")}>
          DETAILS
        </button>
      </div>
      <div className="pt-6">{tab === "overview" ? overview : details}</div>
    </div>
  );
}
