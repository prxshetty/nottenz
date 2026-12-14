"use client";

import { useState } from "react";
import type { ScoredPlayer } from "@/lib/types";

/** One solid color per ranked slot — red, yellow, white, then muted tones. */
export const PLAYER_COLORS = ["#ff4655", "#ffd60a", "#f4f4f5", "#a3a3a3", "#fb923c"];

const METRICS: { label: string; get: (p: ScoredPlayer) => number; max: number; format: (n: number) => string }[] = [
  { label: "ACS", get: (p) => p.stats.acs, max: 320, format: (n) => n.toFixed(0) },
  { label: "K/D", get: (p) => p.stats.kd, max: 1.6, format: (n) => n.toFixed(2) },
  { label: "KDA", get: (p) => p.stats.kda, max: 2.2, format: (n) => n.toFixed(2) },
  { label: "ADR", get: (p) => p.stats.adr, max: 200, format: (n) => n.toFixed(0) },
  { label: "WIN %", get: (p) => p.stats.winPct, max: 100, format: (n) => `${n.toFixed(0)}%` },
  { label: "HEADSHOT %", get: (p) => p.stats.hsPct, max: 50, format: (n) => `${n.toFixed(0)}%` },
];

/** Head-to-head bars: every player gets a colored bar per metric, scaled to the field.
 *  Clicking a legend entry isolates that player (others fade hard). */
export default function ComparisonGraph({ players }: { players: ScoredPlayer[] }) {
  const [selected, setSelected] = useState<number | null>(null);
  const maxOf = (get: (p: ScoredPlayer) => number) => Math.max(...players.map(get), 0.0001);
  const opacityFor = (i: number, isBest: boolean) =>
    selected === null ? (isBest ? 1 : 0.45) : selected === i ? 1 : 0.1;

  return (
    <section className="border border-line bg-panel/50 p-4 sm:p-5">
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 mb-4">
        {players.map((p, i) => {
          const active = selected === i;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSelected(active ? null : i)}
              aria-pressed={active}
              className={`flex items-center gap-2 text-xs font-bold transition-opacity ${selected !== null && !active ? "opacity-40" : "opacity-100"}`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0"
                style={{ backgroundColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
              />
              <span className="max-w-40 truncate">{p.stats.riotId.label}</span>
            </button>
          );
        })}
        {selected !== null && (
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="text-[11px] font-bold tracking-widest text-zinc-500 hover:text-white"
          >
            RESET
          </button>
        )}
      </div>
      <div className="space-y-4">
        {METRICS.map((m) => {
          const fieldMax = Math.max(maxOf(m.get), m.max * 0.4);
          return (
            <div key={m.label}>
              <p className="text-[11px] font-bold tracking-[0.25em] text-zinc-500 mb-1.5">{m.label}</p>
              <div className="space-y-1">
                {players.map((p, i) => {
                  const v = m.get(p);
                  const pct = Math.min(100, (v / fieldMax) * 100);
                  const best = v === maxOf(m.get);
                  return (
                    <div key={i} className="flex items-center gap-2 sm:gap-3" style={{ opacity: opacityFor(i, best) }}>
                      <span className="w-24 sm:w-32 shrink-0 truncate text-[11px] text-zinc-400">{p.stats.riotId.name}</span>
                      <div className="h-2.5 flex-1 bg-ink">
                        <div
                          className="h-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
                        />
                      </div>
                      <span className={`w-12 shrink-0 text-right text-xs tabular-nums ${best && selected === null ? "font-bold text-white" : "text-zinc-500"}`}>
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
