"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { halfAverages, metricValue, type RecentMetric } from "@/lib/recent";
import type { RecentGame } from "@/lib/types";

export interface RecentPlayerInput {
  label: string;
  name: string;
  color: string;
  games: RecentGame[];
}

const METRIC_LABELS: Record<RecentMetric, string> = { acs: "ACS", kd: "K/D", adr: "ADR" };
type ModeFilter = "ranked" | "unranked" | "all";
type ActFilter = "all" | "this" | "previous";

function fmtMetric(v: number, metric: RecentMetric): string {
  return metric === "kd" ? v.toFixed(2) : Math.round(v).toString();
}

function timeAgo(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const mins = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function StatCol({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className="shrink-0 text-right">
      <p className="text-[8px] sm:text-[9px] font-bold tracking-widest text-zinc-500">{label}</p>
      <p className={`text-xs sm:text-sm font-bold tabular-nums ${className}`}>{value}</p>
    </div>
  );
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

  const x = (slot: number) => ML + (slot / 9) * plotW;
  const y = (v: number) => MT + (1 - (v - min) / (max - min || 1)) * plotH;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${METRIC_LABELS[metric]} trend over recent games`}>
      {[0, 0.5, 1].map((t) => {
        const val = min + (max - min) * t;
        const yy = y(val);
        return (
          <g key={t}>
            <line x1={ML} x2={W - MR} y1={yy} y2={yy} stroke="#26262a" strokeWidth="1" />
            {t !== 0.5 && (
              <text x={ML - 6} y={yy + 3} textAnchor="end" fontSize="10" fill="#71717a">
                {fmtMetric(val, metric)}
              </text>
            )}
          </g>
        );
      })}
      {Array.from({ length: 10 }, (_, i) =>
        i === 0 || i === 9 ? (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "end"} fontSize="10" fill="#52525b">
            {i === 0 ? "10 ago" : "latest"}
          </text>
        ) : null,
      )}
      {players.map((p, pi) => {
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
  perfOnly?: boolean;
}[] = [
  { label: "PERF SCORE", get: (g) => g.perfScore ?? -1, format: (n) => (n < 0 ? "—" : Math.round(n).toString()), perfOnly: true },
  { label: "COMBAT SCORE", get: (g) => g.score, format: (n) => Math.round(n).toLocaleString() },
  { label: "ECON / ROUND", get: (g) => g.econAvg ?? -1, format: (n) => (n < 0 ? "—" : Math.round(n).toLocaleString()), perfOnly: true },
  { label: "ABILITY CASTS", get: (g) => g.abilityCasts ?? -1, format: (n) => (n < 0 ? "—" : Math.round(n).toString()), perfOnly: true },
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

function modeMatches(gameMode: string, filter: ModeFilter): boolean {
  const m = gameMode.toLowerCase();
  if (filter === "all") return true;
  if (filter === "ranked") return m === "competitive";
  return m === "unrated";
}

export default function RecentGamesTab({ players }: { players: RecentPlayerInput[] }) {
  const [metric, setMetric] = useState<RecentMetric>("acs");
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("ranked");
  const [actFilter, setActFilter] = useState<ActFilter>("all");

  const hasAny = players.some((p) => p.games.length > 0);

  // Distinct acts present in the pool, newest first.
  const actOptions = useMemo(() => {
    const bySeason = new Map<string, { short: string; lastPlayed: string }>();
    for (const p of players) {
      for (const g of p.games) {
        if (!g.seasonId) continue;
        const cur = bySeason.get(g.seasonId);
        if (!cur || g.startedAt > cur.lastPlayed) {
          bySeason.set(g.seasonId, {
            short: g.seasonShort || g.seasonId.slice(0, 6),
            lastPlayed: g.startedAt,
          });
        }
      }
    }
    return [...bySeason.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed));
  }, [players]);

  const actSeasonId =
    actFilter === "this" ? actOptions[0]?.id : actFilter === "previous" ? actOptions[1]?.id : null;

  const displayGames: RecentGame[][] = useMemo(() => {
    const filtered = players.map((p) =>
      p.games.filter(
        (g) =>
          modeMatches(g.mode, modeFilter) &&
          (actSeasonId == null || g.seasonId === actSeasonId),
      ),
    );
    if (players.length === 1) return [filtered[0].slice(0, 10)];
    // Multiplayer: only matches everyone in the comparison actually played together.
    const idSets = filtered.map((list) => new Set(list.map((g) => g.id).filter(Boolean)));
    const shared = new Set([...idSets[0]].filter((id) => idSets.every((s) => s.has(id))));
    return filtered.map((list) =>
      list
        .filter((g) => shared.has(g.id))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 10),
    );
  }, [players, modeFilter, actSeasonId]);

  const displayPlayers: RecentPlayerInput[] = players.map((p, i) => ({ ...p, games: displayGames[i] ?? [] }));
  const sharedEmpty = players.length > 1 && displayGames[0].length === 0;
  const slots = Array.from({ length: Math.max(0, ...displayGames.map((g) => g.length)) }, (_, i) => i);

  const slotDateOf = (slot: number) => displayGames.map((g) => g[slot]?.date).find((d) => d) ?? "";
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const dayLabel = (iso: string) => {
    const [, m, d] = iso.split("-");
    return `${MONTHS[Number(m) - 1] ?? ""} ${Number(d) ?? ""}`.trim();
  };
  const dayAgg = new Map<string, { w: number; l: number; games: number }>();
  for (const slot of slots) {
    const d = slotDateOf(slot);
    if (!d) continue;
    const agg = dayAgg.get(d) ?? { w: 0, l: 0, games: 0 };
    for (const list of displayGames) {
      const g = list[slot];
      if (!g) continue;
      agg.games++;
      if (g.won) agg.w++;
      else agg.l++;
    }
    dayAgg.set(d, agg);
  }

  if (!hasAny) {
    return (
      <p className="border border-line bg-panel p-6 text-zinc-400 text-sm">
        No stored games for these players yet. Once their matches are fetched once, they will live here.
      </p>
    );
  }

  const labelCls = "font-display block text-[11px] tracking-[0.18em] text-zinc-500 mb-1.5";

  return (
    <div>
      {/* Filters: mode + act */}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span className={labelCls}>MODE</span>
          <div className="flex h-[41px] border border-line">
            {(
              [
                ["ranked", "RANKED"],
                ["unranked", "UNRANKED"],
                ["all", "ALL MODES"],
              ] as [ModeFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModeFilter(key)}
                aria-pressed={modeFilter === key}
                className={`px-3 text-[11px] sm:text-xs font-bold tracking-wider transition-colors ${
                  modeFilter === key ? "bg-valorant text-white" : "bg-panel text-zinc-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto">
          <label htmlFor="matches-act" className={labelCls}>SEASON / ACT</label>
          <select
            id="matches-act"
            value={actFilter}
            onChange={(e) => setActFilter(e.target.value as ActFilter)}
            className="h-[41px] bg-panel border border-line px-3 text-sm font-semibold outline-none focus:border-valorant transition-colors"
          >
            <option value="all">All acts</option>
            {actOptions[0] && <option value="this">This act ({actOptions[0].short})</option>}
            {actOptions[1] && <option value="previous">Previous act ({actOptions[1].short})</option>}
          </select>
        </div>
      </div>

      {sharedEmpty ? (
        <div className="mt-5 border border-line bg-panel p-6 text-center">
          <p className="font-display text-xl">NO SHARED GAMES IN THIS SCOPE</p>
          <p className="text-sm text-zinc-400 mt-2 max-w-md mx-auto">
            These players haven&apos;t queued together in stored {modeFilter === "ranked" ? "ranked" : modeFilter === "unranked" ? "unrated" : ""} games
            {actFilter !== "all" ? " this act" : ""} yet. Broaden the filters to see their solo recent form instead.
          </p>
          <p className="text-xs text-zinc-600 mt-2">
            Tip: compare one player alone to see their full match list, tracker-style.
          </p>
        </div>
      ) : (
        <>
          {/* Legend + metric toggle */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-5">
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
              <TrendChart players={displayPlayers} metric={metric} selected={selected} />
            </section>
            <section className="border border-line bg-panel/50 p-4 sm:p-5 lg:col-span-2">
              <h3 className="text-[11px] font-bold tracking-[0.25em] text-zinc-500 mb-3">FIRST 5 VS LAST 5 — {METRIC_LABELS[metric]}</h3>
              <HalfSplit players={displayPlayers} metric={metric} selected={selected} />
              <p className="mt-3 text-[11px] text-zinc-600">Recent 5 = their 5 newest games. Previous 5 = the five before that.</p>
            </section>
          </div>

          {/* Per-game rows, grouped by day */}
          <div className="mt-6 space-y-2">
            {slots.map((slot) => {
              const gamesAtSlot = displayGames.map((list) => list[slot] ?? null);
              const present = gamesAtSlot.filter(Boolean) as RecentGame[];
              const ids = present.map((g) => g.id).filter(Boolean);
              const sameGame = ids.length >= 2 && new Set(ids).size < ids.length;
              const date = slotDateOf(slot);
              const isOpen = expanded === slot;
              const isGroupStart = slot === 0 || date !== slotDateOf(slot - 1);
              const agg = date ? dayAgg.get(date) : undefined;
              const board = present.find((g) => g.scoreboard)?.scoreboard ?? null;
              return (
                <div key={slot}>
                  {isGroupStart && date && (
                    <div className="flex items-baseline justify-between px-1 pb-2 pt-4 first:pt-0">
                      <span className="font-display text-lg leading-none">{dayLabel(date)}</span>
                      {agg && (
                        <span className="text-[11px] font-bold tracking-widest text-zinc-500">
                          {agg.games} {agg.games === 1 ? "GAME" : "GAMES"} ·{" "}
                          <span className="text-[#35f2a6]">{agg.w}W</span>
                          <span className="text-zinc-600"> {"//"} </span>
                          <span className="text-red-400">{agg.l}L</span>
                        </span>
                      )}
                    </div>
                  )}
                  <div
                    className="border border-line bg-panel/50 cursor-pointer"
                    onClick={() => setExpanded(isOpen ? null : slot)}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpanded(isOpen ? null : slot);
                      }}
                      aria-expanded={isOpen}
                      className="w-full text-left px-4 py-2.5 hover:bg-panel transition-colors"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-[11px] font-bold tracking-[0.25em] text-zinc-500">
                          GAME {slot + 1}
                          {sameGame && <span className="ml-2 text-valorant">SAME GAME</span>}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="text-[10px] text-zinc-500">
                            {timeAgo(present.reduce((a, g) => (g.startedAt > a ? g.startedAt : a), present[0]?.startedAt ?? ""))}
                          </span>
                          <span className={`text-zinc-500 text-xs transition-transform ${isOpen ? "rotate-180" : ""}`}>▾</span>
                        </span>
                      </span>
                    </button>
                    <div>
                      {players.map((p, pi) => {
                        const g = gamesAtSlot[pi];
                        const dim = selected !== null && selected !== pi;
                        if (!g) {
                          return (
                            <div key={pi} className="flex items-center gap-3 border-t border-line px-4 py-3 text-xs text-zinc-600" style={{ opacity: dim ? 0.25 : 1 }}>
                              <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-md bg-ink border border-line shrink-0" />
                              <span className="truncate">{p.name}: no game in this slot</span>
                            </div>
                          );
                        }
                        const kd = g.deaths ? g.kills / g.deaths : g.kills;
                        const dd = g.rounds ? (g.damageMade - g.damageReceived) / g.rounds : 0;
                        return (
                          <div
                            key={pi}
                            className="relative flex items-center gap-3 border-t border-line px-4 py-3"
                            style={{
                              background: g.won ? "rgba(53,242,166,0.055)" : "rgba(255,70,85,0.045)",
                              opacity: dim ? 0.18 : 1,
                            }}
                          >
                            <span
                              className="absolute inset-y-0 left-0 w-1"
                              style={{ backgroundColor: g.won ? "#35f2a6" : "#ff4655" }}
                            />
                            {g.agentImageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={g.agentImageUrl} alt={g.agentName} className="h-10 w-10 sm:h-12 sm:w-12 rounded-md object-cover bg-ink shrink-0" loading="lazy" />
                            ) : (
                              <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-md bg-ink border border-line shrink-0" />
                            )}
                            <div className="min-w-[104px] flex-1 sm:flex-none sm:min-w-[150px]">
                              <p className="flex items-center gap-1.5 text-[10px] text-zinc-500 min-w-0">
                                <span className="h-2 w-2 shrink-0" style={{ backgroundColor: p.color }} />
                                <span className="truncate">
                                  {p.name}
                                  {modeFilter === "all" && g.mode.toLowerCase() !== "competitive" ? ` · ${g.mode}` : ""}
                                </span>
                              </p>
                              <p className="font-bold flex items-center gap-2 min-w-0">
                                <span className="truncate">{g.map}</span>
                                {g.tierIconUrl && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={g.tierIconUrl} alt="" className="h-6 w-6 shrink-0" loading="lazy" />
                                )}
                              </p>
                            </div>
                            <div className="flex items-center justify-end gap-2.5 sm:gap-5 min-w-0 shrink-0">
                              <div className="w-14 shrink-0 text-right">
                                <StatCol
                                  label={g.perfScore != null ? "PERF" : "SCORE"}
                                  value={g.perfScore != null ? Math.round(g.perfScore).toString() : g.score.toLocaleString()}
                                  className="text-white"
                                />
                              </div>
                              <div className="w-10 shrink-0 text-right">
                                <StatCol label="K/D" value={kd.toFixed(1)} className={kd >= 1 ? "text-[#35f2a6]" : "text-red-400"} />
                              </div>
                              <div className="hidden md:block w-[76px] shrink-0 text-right">
                                <p className="text-[9px] font-bold tracking-widest text-zinc-500">K/D/A</p>
                                <p className="text-sm font-bold tabular-nums text-zinc-100">
                                  {g.kills} <span className="text-zinc-600">/</span> {g.deaths} <span className="text-zinc-600">/</span> {g.assists}
                                </p>
                              </div>
                              <div className="hidden lg:block w-11 shrink-0 text-right">
                                <p className="text-[9px] font-bold tracking-widest text-zinc-500">DDΔ</p>
                                <p className="text-sm font-bold tabular-nums text-zinc-100">{`${dd >= 0 ? "+" : ""}${Math.round(dd)}`}</p>
                              </div>
                              <div className="hidden sm:block w-10 shrink-0 text-right">
                                <StatCol label="ACS" value={Math.round(g.acs).toString()} className="text-white" />
                              </div>
                              <div className="w-14 sm:w-[76px] shrink-0 text-right">
                                <p className="font-display text-[11px] sm:text-sm leading-tight" style={{ color: g.won ? "#35f2a6" : "#ff4655" }}>
                                  {g.won ? "VICTORY" : "DEFEAT"}
                                </p>
                                <p className="text-[10px] sm:text-[11px] tabular-nums text-zinc-400">{g.roundScore.replace("-", " : ")}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {isOpen && (
                      <>
  {board && (
                          <div className="px-4 pb-4" onClick={(e) => e.stopPropagation()}>
                            <p className="font-display text-[11px] tracking-[0.25em] text-zinc-500 mb-2" title={`Game ID: ${board.matchId}`}>
                              MATCH SCOREBOARD
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              {[...board.teams]
                                .sort((a, b) => {
                                  const aHas = a.players.some((x) => x.name.toLowerCase() === players[0].name.toLowerCase()) ? 1 : 0;
                                  const bHas = b.players.some((x) => x.name.toLowerCase() === players[0].name.toLowerCase()) ? 1 : 0;
                                  return bHas - aHas;
                                })
                                .map((team, ti) => (
                                <div key={ti} className="border border-line bg-panel p-3" style={{ opacity: team.won ? 1 : 0.8 }}>
                                  <div className="flex items-baseline justify-between gap-2 mb-2">
                                    <p className="font-display text-sm" style={{ color: team.won ? "#35f2a6" : "#ff4655" }}>
                                      {team.won ? "VICTORY" : "DEFEAT"}
                                    </p>
                                    <p className="text-[10px] tabular-nums text-zinc-500 text-right shrink-0">
                                      {board.durationMs != null ? `${Math.floor(board.durationMs / 60000)}:${String(Math.floor((board.durationMs % 60000) / 1000)).padStart(2, "0")}` : ""}
                                      {team.avgTierName ? ` · AVG ${team.avgTierName.toUpperCase()}` : ""}
                                    </p>
                                  </div>
                                  <div className="grid grid-cols-[28px_minmax(0,1fr)_20px_48px_84px_40px] items-center gap-2 px-1.5 pb-1.5 text-[9px] font-bold tracking-widest text-zinc-600">
                                    <span />
                                    <span>PLAYER</span>
                                    <span />
                                    <span className="text-right">PERF</span>
                                    <span className="text-right">K/D/A</span>
                                    <span className="text-right">ACS</span>
                                  </div>
                                  <ul className="space-y-1.5 text-xs">
                                    {team.players.map((sp, si) => {
                                      const comparedIdx = players.findIndex((p) => p.name.toLowerCase() === sp.name.toLowerCase());
                                      return (
                                        <li
                                          key={si}
                                          title={`Game ID: ${board.matchId}`}
                                          className={`relative grid grid-cols-[28px_minmax(0,1fr)_20px_48px_84px_40px] items-center gap-2 rounded py-1 pl-3 pr-1.5 ${comparedIdx >= 0 ? "bg-white/5 font-bold" : ""}`}
                                        >
                                          {comparedIdx >= 0 && (
                                            <span
                                              className="absolute inset-y-0 left-0 w-1 rounded-full"
                                              style={{ backgroundColor: players[comparedIdx].color }}
                                            />
                                          )}
                                          {sp.agentImageUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={sp.agentImageUrl} alt={sp.agentName} className="h-7 w-7 rounded-full object-cover bg-ink shrink-0" loading="lazy" />
                                          ) : (
                                            <span className="h-7 w-7 rounded-full bg-ink border border-line shrink-0" />
                                          )}
                                          <Link
                                            href={`/result?p=${encodeURIComponent(sp.tag ? `${sp.name}#${sp.tag}` : sp.name)}&window=act`}
                                            className="min-w-0 truncate hover:text-white hover:underline underline-offset-2"
                                            title={`Game ID: ${board.matchId} — view ${sp.name}'s profile`}
                                          >
                                            {sp.name}
                                          </Link>
                                          {sp.tierIconUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={sp.tierIconUrl} alt="" className="h-5 w-5 shrink-0" loading="lazy" />
                                          ) : (
                                            <span className="h-5 w-5 shrink-0" />
                                          )}
                                          <span className="text-right tabular-nums text-zinc-100">
                                            {sp.perfScore != null ? Math.round(sp.perfScore) : sp.combatScore.toLocaleString()}
                                          </span>
                                          <span className="text-right tabular-nums text-zinc-300">
                                            {sp.kills}/{sp.deaths}/{sp.assists}
                                          </span>
                                          <span className="text-right tabular-nums text-zinc-300">{Math.round(sp.acs)}</span>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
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
                                  {g.hasPerfDetail && g.firstBloods > 0 ? ` · ${g.firstBloods} first bloods` : ""}
                                  {g.perfGrade ? ` · perf grade: ${g.perfGrade}` : ""}
                                </p>
                                <dl className="mt-3 space-y-1.5 text-xs">
                                  {DETAIL_METRICS.filter((m) => !m.perfOnly || g.hasPerfDetail).map((m) => {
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

                                              </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
