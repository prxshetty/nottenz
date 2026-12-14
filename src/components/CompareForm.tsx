"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadHistory, removeFromHistory, savePlayersToHistory, type HistoryEntry } from "@/lib/history";
import { MAX_PLAYERS, parsePlayerInput } from "@/lib/parse";
import type { WindowKey } from "@/lib/types";

const WINDOWS: { key: WindowKey; label: string }[] = [
  { key: "act", label: "This Act" },
  { key: "20", label: "Last 20" },
  { key: "50", label: "Last 50" },
];

export default function CompareForm() {
  const router = useRouter();
  const [players, setPlayers] = useState<string[]>(["", ""]);
  const [windowKey, setWindowKey] = useState<WindowKey>("act");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  function fillFromHistory(label: string) {
    setPlayers((prev) => {
      const emptyIdx = prev.findIndex((p) => !p.trim());
      if (emptyIdx >= 0) return prev.map((p, j) => (j === emptyIdx ? label : p));
      if (prev.length < MAX_PLAYERS) return [...prev, label];
      return [...prev.slice(0, -1), label];
    });
  }

  function dropHistory(label: string) {
    setHistory(removeFromHistory(label));
  }

  function setPlayer(i: number, v: string) {
    setPlayers((prev) => prev.map((p, j) => (j === i ? v : p)));
  }
  function addPlayer() {
    if (players.length < MAX_PLAYERS) setPlayers((prev) => [...prev, ""]);
  }
  function removePlayer(i: number) {
    if (players.length <= 2) return;
    setPlayers((prev) => prev.filter((_, j) => j !== i));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = players.map((p) => p.trim());
    if (trimmed.some((p) => !p)) {
      setError("Every player slot needs a name. Fill them or remove the empty ones.");
      return;
    }
    setError(null);
    const labels = trimmed
      .map((t) => parsePlayerInput(t)?.label)
      .filter((l): l is string => !!l);
    if (labels.length) setHistory(savePlayersToHistory(labels));
    const qs = new URLSearchParams();
    for (const p of trimmed) qs.append("p", p);
    qs.set("window", windowKey);
    router.push(`/result?${qs.toString()}`);
  }

  const inputCls =
    "w-full bg-panel border border-line focus:border-valorant outline-none px-4 py-3.5 text-base placeholder:text-zinc-600 transition-colors";

  return (
    <form onSubmit={onSubmit} className="w-full max-w-xl space-y-5 text-left">
      {players.map((value, i) => (
        <div key={i}>
          <label htmlFor={`player-${i}`} className="flex items-center justify-between text-xs font-bold tracking-[0.25em] text-valorant mb-2">
            <span>PLAYER {i + 1}</span>
            {players.length > 2 && (
              <button
                type="button"
                onClick={() => removePlayer(i)}
                className="text-zinc-500 hover:text-valorant text-sm leading-none px-1"
                aria-label={`Remove player ${i + 1}`}
              >
                ✕ REMOVE
              </button>
            )}
          </label>
          <input
            id={`player-${i}`}
            value={value}
            onChange={(e) => setPlayer(i, e.target.value)}
            placeholder="tracker.gg URL or Name#TAG"
            autoComplete="off"
            spellCheck={false}
            className={inputCls}
          />
        </div>
      ))}

      <div>
        <button
          type="button"
          onClick={addPlayer}
          disabled={players.length >= MAX_PLAYERS}
          className="text-xs font-bold tracking-[0.2em] border border-line hover:border-valorant disabled:opacity-40 disabled:hover:border-line bg-panel px-4 py-2.5 transition-colors"
        >
          + ADD ANOTHER PLAYER
        </button>
      </div>

      {history.length > 0 && (
        <div>
          <span className="block text-xs font-bold tracking-[0.25em] text-zinc-500 mb-2">YOUR RECENT PLAYERS</span>
          <div className="flex flex-wrap gap-2">
            {history.map((h) => (
              <span
                key={h.label}
                className="inline-flex items-center border border-line bg-panel hover:border-valorant transition-colors"
              >
                <button
                  type="button"
                  onClick={() => fillFromHistory(h.label)}
                  className="px-3 py-1.5 text-sm font-semibold"
                  title="Fill a player slot"
                >
                  {h.label}
                </button>
                <button
                  type="button"
                  onClick={() => dropHistory(h.label)}
                  className="pr-2 text-zinc-500 hover:text-valorant text-xs leading-none"
                  aria-label={`Remove ${h.label} from history`}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-600">Tap one to drop it into a player slot. Stored only in this browser.</p>
        </div>
      )}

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
