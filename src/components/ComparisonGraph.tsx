"use client";

import { useState } from "react";
import PlayerSelect from "@/components/PlayerSelect";
import { PLAYER_COLORS } from "@/lib/colors";
import type { ScoredPlayer } from "@/lib/types";

const METRICS: { label: string; get: (p: ScoredPlayer) => number; max: number; format: (n: number) => string; signed?: boolean }[] = [
  { label: "ACS", get: (p) => p.stats.acs, max: 400, format: (n) => n.toFixed(0) },
  { label: "K/D", get: (p) => p.stats.kd, max: 2.0, format: (n) => n.toFixed(2) },
  { label: "ADR", get: (p) => p.stats.adr, max: 200, format: (n) => n.toFixed(0) },
  { label: "WIN %", get: (p) => p.stats.winPct, max: 100, format: (n) => `${n.toFixed(0)}%` },
  { label: "HEADSHOT %", get: (p) => p.stats.hsPct, max: 50, format: (n) => `${n.toFixed(0)}%` },
  { label: "DMG DIFF/RND", get: (p) => p.stats.damageDiffPerRound, max: 0, format: (n) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}`, signed: true },
];

/** Head-to-head bars — this chart is now the whole comparison (the stat
 *  table below it was removed). Clicking a player name — or using the
 *  Players dropdown — isolates that player; empty selection = everyone.
 *  Signed metrics (DMG DIFF) render as bars from a center line. */
export default function ComparisonGraph({ players }: { players: ScoredPlayer[] }) {
  const [isolated, setIsolated] = useState<ReadonlySet<number>>(new Set());
  const solo = players.length === 1;
  const maxOf = (get: (p: ScoredPlayer) => number) => Math.max(...players.map(get), 0.0001);
  const opacityFor = (i: number, isBest: boolean) =>
    solo || isolated.size === 0 ? (isBest ? 1 : 0.45) : isolated.has(i) ? 1 : 0.08;
  const toggle = (i: number) =>
    setIsolated((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  return (
    <section className="px-card p-4 sm:p-5">
      {!solo && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="font-display text-sm">COMPARE</p>
          <PlayerSelect
            players={players.map((p, i) => ({
              label: p.stats.riotId.label,
              color: PLAYER_COLORS[i % PLAYER_COLORS.length],
            }))}
            isolated={isolated}
            onToggle={toggle}
            onAll={() => setIsolated(new Set())}
          />
        </div>
      )}
      <div className="space-y-4">
        {METRICS.map((m) => {
          const signedMax = m.signed ? Math.max(10, ...players.map((p) => Math.abs(m.get(p)))) : 0;
          return (
            <div key={m.label}>
              <p className="font-pixel text-lg leading-none tracking-[0.2em] text-zinc-500 mb-1.5">{m.label}</p>
              <div className="space-y-1">
                {players.map((p, i) => {
                  const v = m.get(p);
                  const pct = Math.min(100, (v / m.max) * 100);
                  const signedPct = m.signed ? Math.min(100, (Math.abs(v) / signedMax) * 100) : 0;
                  const best = v === maxOf(m.get);
                  return (
                    <div
                      key={i}
                      className="flex items-center gap-2 sm:gap-3"
                      style={{ opacity: opacityFor(i, best) }}
                      title={`${p.stats.riotId.label} — ${m.label}: ${m.format(v)} / ${m.max}`}
                    >
                      {solo ? (
                        <span className="w-20 sm:w-32 shrink-0 truncate text-left font-pixel text-base sm:text-lg text-zinc-300">
                          {p.stats.riotId.name}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggle(i)}
                          aria-pressed={isolated.has(i)}
                          title={`Isolate ${p.stats.riotId.label}`}
                          className="w-20 sm:w-32 shrink-0 cursor-pointer truncate text-left font-pixel text-base sm:text-lg text-zinc-300 hover:text-pix"
                        >
                          {p.stats.riotId.name}
                        </button>
                      )}
                      {m.signed ? (
                        <div className="relative h-3 flex-1 border border-line bg-ink">
                          <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-zinc-500" />
                          <div
                            className="absolute inset-y-0 transition-all"
                            style={{
                              width: `${signedPct / 2}%`,
                              left: v >= 0 ? "50%" : `${50 - signedPct / 2}%`,
                              backgroundColor: PLAYER_COLORS[i % PLAYER_COLORS.length],
                            }}
                          />
                        </div>
                      ) : (
                        <div className="h-3 flex-1 border border-line bg-ink">
                          <div
                            className="h-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
                          />
                        </div>
                      )}
                      <span className={`w-10 sm:w-12 shrink-0 text-right font-pixel text-base sm:text-lg tabular-nums ${best && isolated.size === 0 ? "text-pix" : "text-zinc-500"}`}>
                        {m.format(v)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
