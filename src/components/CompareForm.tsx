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
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  function setPlayer(i: number, v: string) {
    setPlayers((prev) => prev.map((p, j) => (j === i ? v : p)));
  }
  function addPlayer() {
    if (players.length < MAX_PLAYERS) setPlayers((prev) => [...prev, ""]);
  }
  function removePlayer(i: number) {
    if (players.length <= 2) return;
    setPlayers((prev) => prev.filter((_, j) => j !== i));
    setOpenIndex(null);
  }
  function pickFromHistory(i: number, label: string) {
    setPlayer(i, label);
    setOpenIndex(null);
  }
  function dropHistory(label: string) {
    setHistory(removeFromHistory(label));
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
      {players.map((value, i) => {
        const q = value.trim().toLowerCase();
        const suggestions = history.filter((h) => !q || h.label.toLowerCase().includes(q));
        const isOpen = openIndex === i;
        return (
          <div key={i}>
            <label htmlFor={`player-${i}`} className="font-display flex items-center justify-between text-xs tracking-[0.18em] text-valorant mb-2">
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
            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpenIndex(null);
              }}
            >
              <input
                id={`player-${i}`}
                value={value}
                onChange={(e) => {
                  setPlayer(i, e.target.value);
                  setOpenIndex(i);
                }}
                onFocus={() => setOpenIndex(i)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setOpenIndex(null);
                }}
                placeholder="tracker.gg URL or Name#TAG"
                autoComplete="off"
                spellCheck={false}
                className={inputCls}
              />
              {isOpen && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto border border-line bg-panel shadow-2xl shadow-black/60">
                  {history.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-zinc-500">
                      No recent players yet — searched players will show up here.
                    </p>
                  ) : suggestions.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-zinc-500">No matches in your recent players.</p>
                  ) : (
                    suggestions.map((h) => (
                      <div key={h.label} className="flex items-center hover:bg-ink">
                        <button
                          type="button"
                          onClick={() => pickFromHistory(i, h.label)}
                          className="flex flex-1 items-center gap-3 px-3 py-2 text-left text-sm font-semibold"
                        >
                          {h.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={h.image}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded object-cover bg-ink"
                              loading="lazy"
                            />
                          ) : (
                            <span className="h-9 w-9 shrink-0 rounded bg-ink border border-line flex items-center justify-center text-[10px] font-bold text-zinc-400">
                              {h.label.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          {h.label}
                        </button>
                        <button
                          type="button"
                          onClick={() => dropHistory(h.label)}
                          className="px-3 py-2 text-zinc-600 hover:text-valorant text-xs"
                          aria-label={`Remove ${h.label} from recent players`}
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="shrink-0">
          <span className="font-display block text-[11px] tracking-[0.18em] text-zinc-500 mb-1.5">MORE PLAYERS</span>
          <button
            type="button"
            onClick={addPlayer}
            disabled={players.length >= MAX_PLAYERS}
            className="h-[41px] w-full sm:w-auto flex items-center justify-center shrink-0 text-xs font-bold tracking-[0.2em] border border-line hover:border-valorant active:bg-panel disabled:opacity-40 disabled:hover:border-line bg-panel px-4 transition-colors"
          >
            + ADD ANOTHER PLAYER
          </button>
        </div>
        <div className="flex-1 min-w-0">
          <span className="font-display block text-[11px] tracking-[0.18em] text-zinc-500 mb-1.5">COMPARE</span>
          <div className="flex h-[41px] border border-line">
            {WINDOWS.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => setWindowKey(w.key)}
                className={`flex-1 h-full px-2 text-xs sm:text-sm font-semibold transition-colors ${
                  windowKey === w.key ? "bg-valorant text-white" : "bg-panel text-zinc-400 hover:text-white"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-valorant font-semibold">{error}</p>}

      <button
        type="submit"
        className="w-full bg-valorant hover:bg-red-500 active:scale-[0.99] transition text-white font-display text-xl tracking-wide py-4"
      >
        EXPOSE THE FRAUDS
      </button>
      <p className="font-display text-center text-xs tracking-[0.3em] text-zinc-600">
        NO LOGIN. NO EXCUSES. JUST STATS.
      </p>
    </form>
  );
}
