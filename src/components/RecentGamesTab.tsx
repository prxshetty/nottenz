"use client";

import { useMemo, useState } from "react";
import { halfAverages, metricValue, type RecentMetric } from "@/lib/recent";
import type { RecentGame } from "@/lib/types";
import { PLAYER_COLORS } from "./ComparisonGraph";

export interface RecentPlayerInput {
  label: string;
  name: string;
  color: string;
  games: RecentGame[];
}

const METRIC_LABELS: Record<RecentMetric, string> = { acs: "ACS", kd: "K/D", adr: "ADR" };

function fmtMetric(v: number, metric: RecentMetric): string {
  return metric === "kd" ? v.toFixed(2) : Math.round(v).toString();
}

function TrendChart({
  players,
  metric,
  selected,
}: {
  players: RecentPlayerInput[];
  metric: RecentMetric;
  selected: number | null;
}) {
  const W = 640;
  const H = 200;
  const ML = 36;
  const MR = 12;
  const MT = 12;
  const MB = 26;
  const plotW = W - ML - MR;
  const plotH = H - MT - MB;

  const { min, max } = useMemo(() => {
    const vals = players.flatMap((p) => p.games.map((g) => metricValue(g, metric)));
    if (!vals.length) return { min: 0, max: 1 };
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.15 || 10;
    return { min: Math.max(0, lo - pad), max: hi + pad };
  }, [players, metric]);

  const x = (slot: number) => ML + (slot / 9) * plotW; // slot 0 = oldest of the 10
  const y = (v: number) => MT + (1 - (v - min) / (max - min || 1)) * plotH;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${METRIC_LABELS[metric]} trend over last 10 games`}>
      {[0, 0.5, 1].map((t) => {
        const val = min + (max - min) * t;
        const yy = y(val);
        return (
          <g key={t}>
            <line x1={ML} x2={W - MR} y1={yy} y2={yy} stroke="#26262a" strokeWidth="1" />
            <text x={ML - 6} y={yy + 3} textAnchor="end" fontSize="10" fill="#71717a">
              {fmtMetric(val, metric)}
            </text>
          </g>
        );
      })}
      {Array.from({ length: 10 }, (_, i) => (
        <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#52525b">
          {i === 0 ? "10 ago" : i === 9 ? "latest" : i + 1}
        </text>
      ))}
      {players.map((p, pi) => {
        // Chronological order: reverse newest-first array; latest game at right edge.
        const pts = [...p.games].reverse();
        const slotX = (idx: number) => x(Math.max(0, Math.min(9, 9 - (pts.length - 1 - idx))));
        const points = pts.map((g, idx) => `${slotX(idx)},${y(metricValue(g, metric))}`).join(" ");
        const dim = selected !== null && selected !== pi;
        return (
          <g key={pi} opacity={dim ? 0.1 : 1} style={{ transition: "opacity 200ms" }}>
            <polyline points={points} fill="none" stroke={p.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {pts.map((g, idx) => (
              <circle key={idx} cx={slotX(idx)} cy={y(metricValue(g, metric))} r="3" fill={p.color} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function HalfSplit({
  players,
  metric,
  selected,
}: {
  players: RecentPlayerInput[];
  metric: RecentMetric;
  selected: number | null;
}) {
  const rows = players.map((p) => ({ player: p, halves: halfAverages(p.games, metric) }));
  const all = rows.flatMap((r) => [r.halves.recent, r.halves.previous]).filter((v): v is number => v != null);
  const max = Math.max(...all, 0.0001);
  return (
    <div className="space-y-3">
      {rows.map((r, i) => {
        const dim = selected !== null && selected !== i;
        return (
          <div key={i} style={{ opacity: dim ? 0.15 : 1 }} className="transition-opacity">
            <p className="text-xs font-bold mb-1.5 flex items-center gap-2">
              <span className="h-2.5 w-2.5 inline-block" style={{ backgroundColor: r.player.color }} />
              <span className="truncate">{r.player.label}</span>
            </p>
            {(
              [
                ["RECENT 5", r.halves.recent],
                ["PREVIOUS 5", r.halves.previous],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="flex items-center gap-2 mb-1">
                <span className="w-24 shrink-0 text-[10px] tracking-widest text-zinc-500">{label}</span>
                <div className="h-2.5 flex-1 bg-ink">
                  {v != null && (
                    <div className="h-full" style={{ width: `${Math.min(100, (v / max) * 100)}%`, backgroundColor: r.player.color }} />
                  )}
                </div>
                <span className="w-12 shrink-0 text-right text-xs tabular-nums text-zinc-300">
                  {v != null ? fmtMetric(v, metric) : "—"}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

const DETAIL_METRICS: {
  label: string;
  get: (g: RecentGame) => number;
  format: (n: number) => string;
  lowerIsBetter?: boolean;
}[] = [
  { label: "ACS", get: (g) => g.acs, format: (n) => Math.round(n).toString() },
  { label: "K/D", get: (g) => g.kills / (g.deaths || 1), format: (n) => n.toFixed(2) },
  { label: "K/A/D", get: (g) => (g.kills + g.assists) / (g.deaths || 1), format: (n) => n.toFixed(2) },
  { label: "ADR", get: (g) => g.adr, format: (n) => Math.round(n).toString() },
  { label: "HEADSHOT %", get: (g) => g.hsPct, format: (n) => `${Math.round(n)}%` },
  { label: "BODY %", get: (g) => g.bodyPct, format: (n) => `${Math.round(n)}%` },
  { label: "DMG MADE", get: (g) => g.damageMade, format: (n) => Math.round(n).toString() },
  { label: "DMG TAKEN", get: (g) => g.damageReceived, format: (n) => Math.round(n).toString(), lowerIsBetter: true },
  { label: "DMG DIFF", get: (g) => g.damageMade - g.damageReceived, format: (n) => `${n >= 0 ? "+" : ""}${Math.round(n)}` },
];

export default function RecentGamesTab({ players }: { players: RecentPlayerInput[] }) {
  const [metric, setMetric] = useState<RecentMetric>("acs");
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const hasAny = players.some((p) => p.games.length > 0);
  const slots = Array.from({ length: 10 }, (_, i) => i);

  if (!hasAny) {
    return (
      <p className="border border-line bg-panel p-6 text-zinc-400 text-sm">
        No stored games for these players yet. Once their matches are fetched once, the last 10 will live here.
      </p>
    );
  }

  return (
    <div>
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
              <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: p.color }} />
              <span className="max-w-44 truncate">{p.label}</span>
            </button>
          );
        })}
        {selected !== null && (
          <button type="button" onClick={() => setSelected(null)} className="text-[11px] font-bold tracking-widest text-zinc-500 hover:text-white">
            RESET
          </button>
        )}
        <div className="flex border border-line ml-auto">
          {(Object.keys(METRIC_LABELS) as RecentMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              aria-pressed={metric === m}
              className={`px-3 py-1.5 text-xs font-bold transition-colors ${metric === m ? "bg-valorant text-white" : "bg-panel text-zinc-400 hover:text-white"}`}
            >
              {METRIC_LABELS[m]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 mt-5 lg:grid-cols-5">
        <section className="border border-line bg-panel/50 p-4 sm:p-5 lg:col-span-3">
          <h3 className="text-[11px] font-bold tracking-[0.25em] text-zinc-500 mb-2">FORM TREND — {METRIC_LABELS[metric]}</h3>
          <TrendChart players={players} metric={metric} selected={selected} />
        </section>
        <section className="border border-line bg-panel/50 p-4 sm:p-5 lg:col-span-2">
          <h3 className="text-[11px] font-bold tracking-[0.25em] text-zinc-500 mb-3">FIRST 5 VS LAST 5 — {METRIC_LABELS[metric]}</h3>
          <HalfSplit players={players} metric={metric} selected={selected} />
          <p className="mt-3 text-[11px] text-zinc-600">Recent 5 = their 5 newest games. Previous 5 = the five before that.</p>
        </section>
      </div>

      {/* Per-game rows */}
      <div className="mt-6 space-y-2">
        {slots.map((slot) => {
          const gamesAtSlot = players.map((p) => p.games[slot] ?? null);
          const present = gamesAtSlot.filter(Boolean) as RecentGame[];
          const ids = present.map((g) => g.id).filter(Boolean);
          const sameGame = ids.length >= 2 && new Set(ids).size < ids.length;
          const date = present[0]?.date ?? "";
          const isOpen = expanded === slot;
          return (
            <div key={slot} className="border border-line bg-panel/50">
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : slot)}
                aria-expanded={isOpen}
                className="w-full text-left px-4 py-3 hover:bg-panel transition-colors"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold tracking-[0.25em] text-zinc-500">
                    GAME {slot + 1}
                    {date ? ` · ${date}` : ""}
                    {sameGame && <span className="ml-2 text-valorant">SAME GAME</span>}
                  </span>
                  <span className={`text-zinc-500 text-xs transition-transform ${isOpen ? "rotate-180" : ""}`}>▾</span>
                </span>
                <span className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {players.map((p, pi) => {
                    const g = gamesAtSlot[pi];
                    if (!g) {
                      return (
                        <span key={pi} className="flex items-center gap-2 text-xs text-zinc-600 min-w-0" style={{ opacity: selected !== null && selected !== pi ? 0.25 : 1 }}>
                          <span className="h-7 w-7 rounded-full bg-ink border border-line shrink-0" />
                          <span className="truncate">{p.name}: no game</span>
                        </span>
                      );
                    }
                    return (
                      <span key={pi} className="flex items-center gap-2 text-xs min-w-0" style={{ opacity: selected !== null && selected !== pi ? 0.25 : 1 }}>
                        {g.agentImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={g.agentImageUrl} alt={g.agentName} className="h-7 w-7 rounded-full object-cover bg-ink shrink-0" loading="lazy" />
                        ) : (
                          <span className="h-7 w-7 rounded-full bg-ink border border-line shrink-0" />
                        )}
                        <span className={`font-bold px-1.5 py-0.5 shrink-0 ${g.won ? "bg-zinc-200 text-zinc-900" : "bg-red-950 text-red-400"}`}>
                          {g.won ? "W" : "L"}
                        </span>
                        <span className="truncate text-zinc-300">
                          {p.name} · {g.agentName} · {g.map} · {g.kills}/{g.deaths}/{g.assists} · {Math.round(g.acs)} ACS
                        </span>
                      </span>
                    );
                  })}
                </span>
              </button>

              {isOpen && (
                <div className={`grid gap-3 px-4 pb-4 sm:grid-cols-2 ${players.length > 2 ? "lg:grid-cols-3" : ""}`}>
                  {players.map((p, pi) => {
                    const g = gamesAtSlot[pi];
                    if (!g) return null;
                    return (
                      <div key={pi} className="border border-line bg-panel p-4" style={{ opacity: selected !== null && selected !== pi ? 0.3 : 1 }}>
                        <p className="flex items-center gap-2 text-sm font-bold">
                          <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: p.color }} />
                          <span className="truncate">{p.label}</span>
                        </p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {g.agentName} on {g.map} · rounds {g.roundScore} · {g.kills}/{g.deaths}/{g.assists}
                        </p>
                        <dl className="mt-3 space-y-1.5 text-xs">
                          {DETAIL_METRICS.map((m) => {
                            const vals = gamesAtSlot.filter((x): x is RecentGame => !!x).map((x) => m.get(x));
                            const best = m.lowerIsBetter ? Math.min(...vals) : Math.max(...vals);
                            const isBest = m.get(g) === best && new Set(vals).size > 1;
                            return (
                              <div key={m.label} className="flex justify-between gap-2">
                                <dt className="tracking-widest text-zinc-500">{m.label}</dt>
                                <dd className={`tabular-nums font-semibold ${isBest ? "text-valorant" : "text-zinc-200"}`}>{m.format(m.get(g))}</dd>
                              </div>
                            );
                          })}
                        </dl>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
