"use client";

import { useMemo, useState } from "react";
import { agentPerformanceIndex } from "@/lib/agentCompare";
import type { AgentSummary, ModeSplit } from "@/lib/types";

export interface AgentComparePlayer {
  label: string;
  name: string;
  color: string;
  summaries: AgentSummary[];
}

type ModeFilter = "all" | "competitive" | "unrated" | "otherModes";

const MODE_OPTIONS: { key: ModeFilter; label: string }[] = [
  { key: "all", label: "ALL MODES" },
  { key: "competitive", label: "RANKED" },
  { key: "unrated", label: "UNRANKED" },
];

const EMPTY_SPLIT: ModeSplit = { games: 0, wins: 0, winPct: 0, acs: 0, kd: 0, kda: 0, adr: 0, hsPct: 0 };

function fmt(n: number, digits = 0): string {
  return n.toFixed(digits);
}

function effectiveSplit(s: AgentSummary | null, mode: ModeFilter, seasonId: string): ModeSplit {
  if (!s) return EMPTY_SPLIT;
  if (seasonId !== "all") {
    const se = s.seasons.find((x) => x.seasonId === seasonId);
    if (!se) return EMPTY_SPLIT;
    return mode === "all" ? se.total : se[mode];
  }
  return mode === "all"
    ? { games: s.games, wins: s.wins, winPct: s.winPct, acs: s.acs, kd: s.kd, kda: s.kda, adr: s.adr, hsPct: s.hsPct }
    : s[mode];
}

function SplitBlock({ title, split }: { title: string; split: ModeSplit }) {
  return (
    <div className="mt-4">
      <p className="font-display text-[11px] tracking-[0.25em] text-zinc-500">{title}</p>
      {split.games === 0 ? (
        <p className="text-xs text-zinc-600 mt-1.5">No games here yet.</p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          {(
            [
              ["GAMES", `${split.games} (${split.wins}W)`],
              ["WIN %", `${fmt(split.winPct)}%`],
              ["ACS", fmt(split.acs)],
              ["K/D", fmt(split.kd, 2)],
              ["KDA", fmt(split.kda, 2)],
              ["ADR", fmt(split.adr)],
              ["HS %", `${fmt(split.hsPct)}%`],
            ] as [string, string][]
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2">
              <dt className="tracking-widest text-zinc-500">{k}</dt>
              <dd className="tabular-nums font-semibold text-zinc-200">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function AgentCompareTab({ players }: { players: AgentComparePlayer[] }) {
  const agents = useMemo(() => {
    const union = new Map<string, { name: string; uuid: string | null; imageUrl: string | null; games: number }>();
    for (const p of players) {
      for (const s of p.summaries) {
        const key = s.name.toLowerCase();
        const cur = union.get(key);
        union.set(key, {
          name: s.name,
          uuid: cur?.uuid ?? s.uuid,
          imageUrl: cur?.imageUrl ?? s.imageUrl,
          games: (cur?.games ?? 0) + s.games,
        });
      }
    }
    return [...union.values()].sort((a, b) => b.games - a.games);
  }, [players]);

  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [seasonId, setSeasonId] = useState<string>("all");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const selected = agents.find((a) => a.name === selectedName) ?? agents[0] ?? null;

  const gamesLabel = (agentName: string) =>
    players
      .map((p) => {
        const s = p.summaries.find((x) => x.name.toLowerCase() === agentName.toLowerCase());
        return `${p.name} ${s?.games ?? 0}g`;
      })
      .join(" · ");

  const perPlayer = useMemo(
    () =>
      players.map((p) =>
        selected ? (p.summaries.find((s) => s.name.toLowerCase() === selected.name.toLowerCase()) ?? null) : null,
      ),
    [players, selected],
  );

  const seasonOptions = useMemo(() => {
    const map = new Map<string, { short: string; lastPlayed: string; games: number }>();
    for (const s of perPlayer) {
      if (!s) continue;
      for (const se of s.seasons) {
        const cur = map.get(se.seasonId);
        map.set(se.seasonId, {
          short: se.short,
          lastPlayed: cur && cur.lastPlayed > se.lastPlayed ? cur.lastPlayed : se.lastPlayed,
          games: (cur?.games ?? 0) + se.total.games,
        });
      }
    }
    return [...map.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed));
  }, [perPlayer]);

  const effectiveSeason = seasonId !== "all" && seasonOptions.some((o) => o.id === seasonId) ? seasonId : "all";

  const splits = useMemo(
    () => perPlayer.map((s) => effectiveSplit(s, modeFilter, effectiveSeason)),
    [perPlayer, modeFilter, effectiveSeason],
  );

  const verdict = useMemo(() => {
    const scores = perPlayer.map((s, i) => (s ? agentPerformanceIndex(splits[i]) : null));
    const present = scores.map((v, i) => (v != null && splits[i].games > 0 ? i : -1)).filter((i) => i >= 0);
    let winner: number | null = null;
    if (present.length === 1 && splits[present[0]].games >= 3) winner = present[0];
    else if (present.length > 1) {
      const max = Math.max(...present.map((i) => scores[i]!));
      const tops = present.filter((i) => scores[i] === max);
      if (tops.length === 1) winner = tops[0];
    }
    return { winner, scores };
  }, [perPlayer, splits]);

  if (!agents.length || !selected) {
    return (
      <p className="border border-line bg-panel p-6 text-zinc-400 text-sm">
        No stored games for these players yet — agent face-offs appear once their matches are fetched.
      </p>
    );
  }

  const labelCls = "font-display block text-[11px] tracking-[0.18em] text-zinc-500 mb-1.5";

  return (
    <div>
      {/* Filters: agent dropdown / mode / act */}
      <div className="flex flex-col lg:flex-row lg:items-end gap-3">
        <div className="w-full lg:w-72 shrink-0">
          <span className={labelCls}>AGENT</span>
          <div
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropdownOpen(false);
            }}
          >
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              aria-expanded={dropdownOpen}
              className="flex h-[52px] w-full items-center gap-3 border border-line bg-panel px-3 hover:border-zinc-500 transition-colors"
            >
              {selected.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={selected.imageUrl} alt={selected.name} className="h-9 w-9 rounded-full object-cover bg-ink shrink-0" />
              ) : (
                <span className="h-9 w-9 rounded-full bg-ink border border-line flex items-center justify-center text-[10px] font-bold text-zinc-400 shrink-0">
                  {selected.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="flex-1 text-left leading-tight min-w-0">
                <span className="block text-sm font-bold truncate">{selected.name}</span>
                <span className="block text-[11px] text-zinc-500 tabular-nums truncate">{gamesLabel(selected.name)}</span>
              </span>
              <span className={`text-zinc-500 text-xs transition-transform ${dropdownOpen ? "rotate-180" : ""}`}>▾</span>
            </button>
            {dropdownOpen && (
              <div className="absolute z-30 mt-1 max-h-80 w-full overflow-auto border border-line bg-panel shadow-2xl shadow-black/60">
                {agents.map((a) => {
                  const active = a.name === selected.name;
                  return (
                    <button
                      key={a.name}
                      type="button"
                      onClick={() => {
                        setSelectedName(a.name);
                        setDropdownOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-ink transition-colors ${active ? "bg-ink" : ""}`}
                    >
                      {a.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.imageUrl} alt="" className="h-9 w-9 rounded-full object-cover bg-ink shrink-0" loading="lazy" />
                      ) : (
                        <span className="h-9 w-9 rounded-full bg-ink border border-line flex items-center justify-center text-[10px] font-bold text-zinc-400 shrink-0">
                          {a.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span className="flex-1 text-sm font-bold truncate">{a.name}</span>
                      <span className="text-[11px] text-zinc-500 tabular-nums shrink-0">{gamesLabel(a.name)}</span>
                      {active && <span className="text-valorant text-xs">●</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div>
          <span className={labelCls}>MODE</span>
          <div className="flex h-[52px] border border-line">
            {MODE_OPTIONS.map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => setModeFilter(o.key)}
                aria-pressed={modeFilter === o.key}
                className={`flex-1 sm:flex-none px-3 text-[11px] sm:text-xs font-bold tracking-wider transition-colors ${
                  modeFilter === o.key ? "bg-valorant text-white" : "bg-panel text-zinc-400 hover:text-white"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:ml-auto">
          <label htmlFor="agent-season" className={labelCls}>SEASON / ACT</label>
          <select
            id="agent-season"
            value={effectiveSeason}
            onChange={(e) => setSeasonId(e.target.value)}
            className="h-[52px] w-full lg:w-52 bg-panel border border-line px-3 text-sm font-semibold outline-none focus:border-valorant transition-colors"
          >
            <option value="all">All acts</option>
            {seasonOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short} · {o.games}g
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Per-player cards */}
      <div className={`grid gap-4 mt-5 sm:grid-cols-2 ${players.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {players.map((p, i) => {
          const s = perPlayer[i];
          const isWinner = verdict.winner === i;
          return (
            <div key={i} className={`border bg-panel p-5 ${isWinner ? "border-valorant" : "border-line"}`}>
              <div className="flex items-center gap-3">
                {selected.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selected.imageUrl}
                    alt={selected.name}
                    className="h-14 w-14 rounded-full object-cover bg-ink border border-line shrink-0"
                    loading="lazy"
                  />
                ) : (
                  <span className="h-14 w-14 rounded-full bg-ink border border-line flex items-center justify-center text-xs font-bold text-zinc-400 shrink-0">
                    {selected.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 leading-tight">
                  <p className="flex items-center gap-2 font-bold">
                    <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="truncate">{p.label}</span>
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    on {selected.name}
                    {isWinner && <span className="ml-2 font-bold tracking-widest text-valorant">BETTER {selected.name.toUpperCase()}</span>}
                  </p>
                </div>
              </div>
              {s ? (
                effectiveSeason === "all" && modeFilter === "all" ? (
                  <>
                    <SplitBlock title="RANKED" split={effectiveSplit(s, "competitive", effectiveSeason)} />
                    <SplitBlock title="UNRANKED" split={effectiveSplit(s, "unrated", effectiveSeason)} />
                    <SplitBlock title="OTHER MODES" split={effectiveSplit(s, "otherModes", effectiveSeason)} />
                  </>
                ) : (
                  <SplitBlock
                    title={modeFilter === "all" ? "ALL MODES" : MODE_OPTIONS.find((o) => o.key === modeFilter)?.label ?? "ALL MODES"}
                    split={splits[i]}
                  />
                )
              ) : (
                <p className="text-sm text-zinc-500 mt-3">Never played {selected.name} in stored games.</p>
              )}
            </div>
          );
        })}
      </div>
      {/* Verdict */}
      <div className="mt-5 border-l-4 border-valorant bg-panel p-5">
        {players.length === 1 ? (
          <>
            <p className="font-display text-2xl sm:text-3xl leading-tight">
              {players[0].label} <span className="text-valorant">ON {selected.name.toUpperCase()}</span>
            </p>
            <p className="text-sm text-zinc-400 mt-1.5">
              {splits[0].games} games · {fmt(splits[0].acs)} ACS · {fmt(splits[0].kd, 2)} K/D · {fmt(splits[0].winPct)}% WR
              {effectiveSeason !== "all" ? " in this act" : " overall"}
            </p>
          </>
        ) : verdict.winner !== null ? (
          <>
            <p className="font-display text-2xl sm:text-3xl leading-tight">
              BETTER {selected.name.toUpperCase()}:{" "}
              <span className="text-valorant">{players[verdict.winner].label}</span>
            </p>
            <p className="text-sm text-zinc-400 mt-1.5">
              {perPlayer.map((s, i) =>
                s && splits[i].games > 0
                  ? `${players[i].label} — ${splits[i].games} games · ${fmt(splits[i].acs)} ACS · ${fmt(splits[i].kd, 2)} K/D · ${fmt(splits[i].winPct)}% WR`
                  : `${players[i].label} — no ${selected.name} games in scope`,
              ).join("  ·  ")}
            </p>
          </>
        ) : (
          <>
            <p className="font-display text-2xl sm:text-3xl leading-tight">NO CLEAR BETTER {selected.name.toUpperCase()}… YET</p>
            <p className="text-sm text-zinc-400 mt-1.5">
              {perPlayer.map((s, i) =>
                s && splits[i].games > 0
                  ? `${players[i].label} — ${splits[i].games} games · index ${verdict.scores[i]}`
                  : `${players[i].label} — no ${selected.name} games in scope`,
              ).join("  ·  ")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
