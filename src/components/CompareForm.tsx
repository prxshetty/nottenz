"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import RoleLoader from "@/components/RoleLoader";
import { loadHistory, removeFromHistory, savePlayersToHistory, type HistoryEntry } from "@/lib/history";
import { MAX_PLAYERS, parsePlayerInput } from "@/lib/parse";

export default function CompareForm({
  initialPlayers,
  variant = "hero",
}: {
  initialPlayers?: string[];
  variant?: "hero" | "bar";
}) {
  const router = useRouter();
  const [players, setPlayers] = useState<string[]>(
    initialPlayers && initialPlayers.length > 0 ? initialPlayers : [""],
  );
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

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
      setError("Enter a Riot ID (Name#TAG) to continue.");
      return;
    }
    setError(null);
    const labels = filled
      .map((t) => parsePlayerInput(t)?.label)
      .filter((l): l is string => !!l);
    if (labels.length) setHistory(savePlayersToHistory(labels));
    const qs = new URLSearchParams();
    for (const p of filled) qs.append("p", p);
    startTransition(() => {
      router.push(`/result?${qs.toString()}`);
    });
  }

  const compact = variant === "bar";
  const filledCount = players.filter((p) => p.trim()).length;
  const actionLabel = filledCount > 1 ? "COMPARE" : "VIEW STATS";
  const inputCls = compact
    ? "w-full h-[42px] bg-ink border-[2px] border-line focus:border-pix outline-none px-3 font-pixel text-base sm:text-lg placeholder:text-zinc-600 transition-colors"
    : "w-full bg-ink border-[3px] border-line focus:border-pix outline-none px-4 py-3 font-pixel text-xl sm:text-2xl placeholder:text-zinc-600 transition-colors";

  return (
    <form
      onSubmit={onSubmit}
      className={compact ? "w-full" : "w-full max-w-xl space-y-3 text-left"}
      style={{ viewTransitionName: "compare-form" }}
    >
      <div className={compact ? "flex flex-wrap items-center gap-2" : "space-y-3"}>
        {players.map((value, i) => {
          const q = value.trim().toLowerCase();
          const suggestions = history.filter((h) => !q || h.label.toLowerCase().includes(q));
          const isOpen = openIndex === i;
          return (
            <div key={i} className={compact ? "min-w-[140px] flex-1" : ""}>
              {!compact && (
                <label htmlFor={`player-${i}`} className="font-display flex items-center justify-between text-[10px] tracking-[0.18em] text-pix mb-1.5">
                  <span>AGENT {i + 1}</span>
                  <span className="flex items-center gap-3">
                    {i === players.length - 1 && (
                      <button
                        type="button"
                        onClick={addPlayer}
                        disabled={players.length >= MAX_PLAYERS}
                        aria-label="Add another agent"
                        title="Add another agent"
                        className="font-pixel text-base leading-none tracking-[0.14em] text-zinc-400 transition hover:text-pix disabled:opacity-40 disabled:hover:text-zinc-400"
                      >
                        + add
                      </button>
                    )}
                    {players.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePlayer(i)}
                        className="text-zinc-500 hover:text-valorant font-pixel text-lg leading-none px-1"
                        aria-label={`Remove agent ${i + 1}`}
                      >
                        ✕
                      </button>
                    )}
                  </span>
                </label>
              )}
              {compact && null}
              <div
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpenIndex(null);
                }}
              >
                <div className={compact ? "flex" : ""}>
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
                    placeholder="Name#TAG"
                    autoComplete="off"
                    spellCheck={false}
                    className={inputCls}
                  />
                  {compact && players.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePlayer(i)}
                      className="ml-1 shrink-0 h-[42px] px-2 border-[2px] border-line bg-panel text-zinc-500 hover:text-valorant hover:border-pix font-pixel text-base"
                      aria-label={`Remove agent ${i + 1}`}
                    >
                      ✕
                    </button>
                  )}
                </div>
                {isOpen && history.length > 0 && suggestions.length > 0 && (
                  <div className="px-menu absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto">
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
                              className="h-9 w-9 shrink-0 object-cover bg-ink"
                              loading="lazy"
                            />
                          ) : (
                            <span className="h-9 w-9 shrink-0 bg-ink border border-line flex items-center justify-center font-pixel text-base text-zinc-400">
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

        <div className={compact ? "flex gap-2 shrink-0" : "flex"}>
          {compact && (
            <button
              type="button"
              onClick={addPlayer}
              disabled={players.length >= MAX_PLAYERS}
              aria-label="Add another agent"
              title="Add another agent"
              className="h-[42px] w-[42px] shrink-0 flex items-center justify-center border-[2px] border-line bg-panel text-zinc-300 shadow-[3px_3px_0_var(--shadow-px)] hover:border-pix hover:text-zinc-100 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-40 transition"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="h-5 w-5">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}
          <button
            type="submit"
            disabled={isPending}
            className={compact
              ? "h-[42px] shrink-0 border-[2px] border-[var(--shadow-px)] bg-valorant hover:brightness-110 active:translate-x-[2px] active:translate-y-[2px] transition text-white font-display text-xs tracking-wide px-4 shadow-[3px_3px_0_var(--shadow-px)] active:shadow-none disabled:opacity-60"
              : "flex-1 min-w-0 border-[3px] border-[var(--shadow-px)] bg-valorant hover:brightness-110 active:translate-x-[2px] active:translate-y-[2px] transition text-white font-display text-sm sm:text-base tracking-wide py-4 px-2 shadow-[4px_4px_0_var(--shadow-px)] active:shadow-none disabled:opacity-60"}
          >
            {isPending ? "..." : actionLabel}
          </button>
        </div>
      </div>

      {error && <p className={`font-pixel text-valorant ${compact ? "mt-2 text-base" : "text-xl"}`}>{error}</p>}

      {isPending && (
        <div className={compact ? "mt-3 flex items-center gap-3" : "mt-1 flex items-center gap-3 justify-center"}>
          <RoleLoader />
          <p className="font-pixel text-lg tracking-[0.2em] text-zinc-400 animate-pulse-red">FETCHING THE RECEIPTS…</p>
        </div>
      )}
    </form>
  );
}
