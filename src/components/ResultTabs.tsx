"use client";

import { useState, type ReactNode } from "react";

export interface ResultTab {
  id: string;
  label: string;
  content: ReactNode;
}

/** All tab panels stay mounted (inactive ones hidden) so client state like judge streams survives switching. */
export default function ResultTabs({ tabs }: { tabs: ResultTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const btn = (isActive: boolean) =>
    `flex-1 min-w-0 whitespace-nowrap px-1 py-3 font-pixel text-xl sm:text-2xl tracking-[0.1em] transition-colors border-b-4 -mb-[3px] ${
      isActive ? "border-pix text-zinc-100" : "border-transparent text-zinc-500 hover:text-zinc-200"
    }`;
  return (
    <div className="mt-10">
      <div className="flex border-b-[3px] border-line" role="tablist" aria-label="Result views">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            className={btn(active === t.id)}
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} hidden={active !== t.id} className="pt-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
