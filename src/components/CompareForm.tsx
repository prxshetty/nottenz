"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadHistory, removeFromHistory, savePlayersToHistory, type HistoryEntry } from "@/lib/history";
import { MAX_PLAYERS, parsePlayerInput } from "@/lib/parse";
export default function CompareForm() {
  const router = useRouter();
  const [players, setPlayers] = useState<string[]>([""]);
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
    if (players.length <= 1) return;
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
    const filled = trimmed.filter(Boolean);
    if (!filled.length) {
      setError("Player one is required — everyone else is optional.");
      return;
    }
    setError(null);
    const labels = filled
      .map((t) => parsePlayerInput(t)?.label)
      .filter((l): l is string => !!l);
    if (labels.length) setHistory(savePlayersToHistory(labels));
    const qs = new URLSearchParams();
    for (const p of filled) qs.append("p", p);
    // Window defaults to "This Act" server-side; changeable post-submit in the result header.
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
              <span>
                PLAYER {i + 1}
                {i > 0 && <span className="ml-2 text-[9px] tracking-[0.2em] text-zinc-600">OPTIONAL</span>}
              </span>
              {players.length > 1 && (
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
              {isOpen && history.length > 0 && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto border border-line bg-panel shadow-2xl shadow-black/60">
                  {suggestions.map((h) => (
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
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {error && <p className="text-sm text-valorant font-semibold">{error}</p>}

      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={addPlayer}
          disabled={players.length >= MAX_PLAYERS}
          aria-label="Add another player"
          title="Add another player"
          className="w-14 shrink-0 flex items-center justify-center border border-line bg-panel text-zinc-300 hover:border-valorant hover:text-white active:scale-[0.97] disabled:opacity-40 disabled:hover:border-line transition"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="h-6 w-6">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button
          type="submit"
          className="flex-1 bg-valorant hover:bg-red-500 active:scale-[0.99] transition text-white font-display text-xl tracking-wide py-4"
        >
          EXPOSE THE FRAUDS
        </button>
      </div>
      <p className="font-display text-center text-xs tracking-[0.3em] text-zinc-600">
        NO LOGIN. NO EXCUSES. JUST STATS.
      </p>
    </form>
  );
}
