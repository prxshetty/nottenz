"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WindowKey } from "@/lib/types";

const WINDOWS: { key: WindowKey; label: string }[] = [
  { key: "act", label: "This Act" },
  { key: "20", label: "Last 20" },
  { key: "50", label: "Last 50" },
];

export default function CompareForm() {
  const router = useRouter();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [windowKey, setWindowKey] = useState<WindowKey>("act");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!a.trim() || !b.trim()) {
      setError("Both players required. No excuses.");
      return;
    }
    const qs = new URLSearchParams({ a: a.trim(), b: b.trim(), window: windowKey });
    router.push(`/result?${qs.toString()}`);
  }

  const inputCls =
    "w-full bg-panel border border-line focus:border-valorant outline-none px-4 py-3.5 text-base placeholder:text-zinc-600 transition-colors";

  return (
    <form onSubmit={onSubmit} className="w-full max-w-xl space-y-5">
      <div>
        <label htmlFor="player-a" className="block text-xs font-bold tracking-[0.25em] text-valorant mb-2">
          PLAYER ONE
        </label>
        <input
          id="player-a"
          value={a}
          onChange={(e) => setA(e.target.value)}
          placeholder="tracker.gg URL or Name#TAG"
          autoComplete="off"
          spellCheck={false}
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="player-b" className="block text-xs font-bold tracking-[0.25em] text-valorant mb-2">
          PLAYER TWO
        </label>
        <input
          id="player-b"
          value={b}
          onChange={(e) => setB(e.target.value)}
          placeholder="tracker.gg URL or Name#TAG"
          autoComplete="off"
          spellCheck={false}
          className={inputCls}
        />
      </div>

      <div>
        <span className="block text-xs font-bold tracking-[0.25em] text-zinc-500 mb-2">COMPARE</span>
        <div className="flex border border-line">
          {WINDOWS.map((w) => (
            <button
              key={w.key}
              type="button"
              onClick={() => setWindowKey(w.key)}
              className={`flex-1 px-3 py-2.5 text-sm font-semibold transition-colors ${
                windowKey === w.key ? "bg-valorant text-white" : "bg-panel text-zinc-400 hover:text-white"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-valorant font-semibold">{error}</p>}

      <button
        type="submit"
        className="w-full bg-valorant hover:bg-red-500 active:scale-[0.99] transition text-white font-display text-xl tracking-wide py-4"
      >
        EXPOSE THE FRAUDS
      </button>
      <p className="text-center text-xs tracking-[0.2em] text-zinc-600">
        NO LOGIN. NO EXCUSES. JUST STATS.
      </p>
    </form>
  );
}
