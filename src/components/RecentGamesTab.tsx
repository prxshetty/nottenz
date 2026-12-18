"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { halfAverages, metricValue, type RecentMetric } from "@/lib/recent";
import MenuSelect from "@/components/MenuSelect";
import ModeSelect, { type ModeFilter } from "@/components/ModeSelect";
import PlayerSelect from "@/components/PlayerSelect";
import AgentSelect from "@/components/AgentSelect";
import { agentPxUrl, agentSlug } from "@/lib/agentPx";
import { agentPerformanceIndex } from "@/lib/agentCompare";
import { agentRole, ROLES, roleIconUrl } from "@/lib/roles";
import type { PerfInfo } from "@/lib/recent";
import type { AgentSummary, MatchScoreboard, ModeSplit, RecentGame } from "@/lib/types";

export interface RecentPlayerInput {
  label: string;
  name: string;
  tag: string;
  region: string;
  color: string;
  games: RecentGame[];
}

const METRIC_LABELS: Record<RecentMetric, string> = { acs: "ACS", kd: "K/D", adr: "ADR" };

type MatchDetailState =
  | { status: "loading" }
  | { status: "done"; perf: PerfInfo | null; scoreboard: MatchScoreboard | null }
  | { status: "error" };

/** Detail cache key: a match's data is shared, a player's perf info is not. */
function detailKey(matchId: string, label: string): string {
  return `${matchId}|${label.toLowerCase()}`;
}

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

function StatCol({ label, value, className = "", suffix }: { label: string; value: string; className?: string; suffix?: React.ReactNode }) {
  return (
    <div className="shrink-0 text-right">
      <p className="font-pixel text-xs sm:text-base leading-none tracking-wide sm:tracking-widest whitespace-nowrap text-zinc-500">{label}</p>
      <p className={`block whitespace-nowrap font-pixel text-base sm:text-xl leading-tight tabular-nums ${className}`}>
        {value}
        {suffix}
      </p>
    </div>
  );
}

/** One crest badge with an instant custom tooltip (no native title).
 *  Magnifies on its own hover only, not on row hover. */
function BadgeImg({
  src,
  alt,
  tip,
  count,
  countClass = "text-gold",
  sizeClass = "h-6 w-6 sm:h-7 sm:w-7",
}: {
  src: string;
  alt: string;
  tip: string;
  count?: number;
  countClass?: string;
  sizeClass?: string;
}) {
  return (
    <span className="badge-wrap relative inline-flex transition-transform duration-150 hover:scale-125">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className={`${sizeClass} object-contain pixelated`} loading="lazy" />
      {count != null && count > 1 && (
        <span className={`absolute bottom-0 left-1/2 -translate-x-1/2 font-pixel text-[9px] leading-none [text-shadow:1px_1px_0_var(--shadow-px)] ${countClass}`}>×{count}</span>
      )}
      <span className="badge-tip pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 -translate-x-1/2 whitespace-nowrap border-2 border-line bg-panel px-1.5 py-0.5 font-pixel text-[10px] leading-none text-zinc-100 shadow-[2px_2px_0_var(--shadow-px)]">
        {tip}
      </span>
    </span>
  );
}

/** Crest badges rendered inline after the map name / personal board
 *  position in collapsed match rows. Artwork: Pixel Art Achievement
 *  Badge Set crops in public/badges/set (ACE = skulls crest; a 1v5
 *  clutch folds into ACE, as does 5K). */
function InlineBadges({ g, mvp }: { g: RecentGame; mvp?: boolean }) {
  const clutchEntries = Object.entries(g.tags.clutches)
    .map(([n, c]) => [Number(n), c] as const)
    .filter(([n]) => n < 5)
    .sort((a, b) => b[0] - a[0]);
  const clutch5 = g.tags.clutches[5] ?? 0;
  const aceCount = g.tags.aces > 0 ? g.tags.aces : clutch5;
  if (!mvp && !aceCount && clutchEntries.length === 0 && !g.tags.quads && !g.tags.triples && !g.tags.clutchLost1v1) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {mvp && <BadgeImg src="/badges/set/mvp.png" alt="MVP" tip="MVP" />}
      {aceCount > 0 && (
        <BadgeImg
          src="/badges/set/ace.png"
          alt="ACE"
          tip={clutch5 > 0 ? `ACE · 1v5 clutch` : `ACE`}
          count={aceCount}
        />
      )}
      {clutchEntries.map(([n, c]) => (
        <BadgeImg
          key={n}
          src={`/badges/set/clutch1v${n}.png`}
          alt={`1v${n} clutch`}
          tip={`1v${n} clutch${c > 1 ? ` ×${c}` : ""}`}
          count={c}
          countClass="text-pix"
        />
      ))}
      {g.tags.quads > 0 && (
        <BadgeImg src="/badges/set/4k.png" alt="4K" tip={`4K${g.tags.quads > 1 ? ` ×${g.tags.quads}` : ""}`} count={g.tags.quads} />
      )}
      {g.tags.triples > 0 && (
        <BadgeImg src="/badges/set/3k.png" alt="3K" tip={`3K${g.tags.triples > 1 ? ` ×${g.tags.triples}` : ""}`} count={g.tags.triples} countClass="text-pix" />
      )}
      {g.tags.clutchLost1v1 > 0 && (
        <BadgeImg
          src="/badges/set/lost1v1.png"
          alt="1v1 lost"
          tip={`1v1 lost${g.tags.clutchLost1v1 > 1 ? ` ×${g.tags.clutchLost1v1}` : ""}`}
          count={g.tags.clutchLost1v1}
          countClass="text-zinc-400"
        />
      )}
    </span>
  );
}

function TrendChart({
  players,
  metric,
  isolated,
}: {
  players: RecentPlayerInput[];
  metric: RecentMetric;
  isolated: ReadonlySet<number>;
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
            <line x1={ML} x2={W - MR} y1={yy} y2={yy} style={{ stroke: "var(--color-line)" }} strokeWidth="1" />
            {t !== 0.5 && (
              <text x={ML - 6} y={yy + 3} textAnchor="end" fontSize="10" style={{ fill: "var(--color-zinc-500)" }}>
                {fmtMetric(val, metric)}
              </text>
            )}
          </g>
        );
      })}
      {Array.from({ length: 10 }, (_, i) =>
        i === 0 || i === 9 ? (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "end"} fontSize="10" style={{ fill: "var(--color-zinc-600)" }}>
            {i === 0 ? "oldest" : "latest"}
          </text>
        ) : null,
      )}
      {players.map((p, pi) => {
        const pts = [...p.games].reverse();
        const slotX = (idx: number) => (pts.length <= 1 ? x(9) : ML + (idx / (pts.length - 1)) * plotW);
        const points = pts.map((g, idx) => `${slotX(idx)},${y(metricValue(g, metric))}`).join(" ");
        const dim = isolated.size > 0 && !isolated.has(pi);
        return (
          <g key={pi} opacity={dim ? 0.1 : 1} style={{ transition: "opacity 200ms" }}>
            <polyline points={points} fill="none" style={{ stroke: p.color }} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {pts.map((g, idx) => (
              <circle key={idx} cx={slotX(idx)} cy={y(metricValue(g, metric))} r="3" style={{ fill: p.color }} />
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
  isolated,
}: {
  players: RecentPlayerInput[];
  metric: RecentMetric;
  isolated: ReadonlySet<number>;
}) {
  const rows = players.map((p) => ({ player: p, halves: halfAverages(p.games, metric) }));
  const all = rows.flatMap((r) => [r.halves.recent, r.halves.previous]).filter((v): v is number => v != null);
  const max = Math.max(...all, 0.0001);
  return (
    <div className="space-y-3">
      {rows.map((r, i) => {
        const dim = isolated.size > 0 && !isolated.has(i);
        return (
          <div key={i} style={{ opacity: dim ? 0.15 : 1 }} className="transition-opacity">
            <p className="font-pixel text-lg leading-none mb-1.5 truncate" style={{ color: r.player.color }}>
              {r.player.label}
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

function imgSrc(pxAgents: string[], name: string, remote: string | null | undefined): string | undefined {
  const r = remote ?? undefined;
  return r && pxAgents.includes(agentSlug(name)) ? agentPxUrl(name) : r;
}

export default function RecentGamesTab({
  players: initialPlayers,
  pxAgents = [],
  seasonOptions,
  selectedActId,
  baseParams,
  agentSummaries,
}: {
  players: RecentPlayerInput[];
  pxAgents?: string[];
  /** Full act/season list (same source as the Agents tab); falls back to acts present in recent games. */
  seasonOptions?: { id: string; short: string }[];
  /** Resolved selected act season id (controls the whole comparison). */
  selectedActId?: string;
  /** URL query params for the player list (used when changing act). */
  baseParams?: string;
  /** Per-player all-history agent summaries, for the agent verdict strip. */
  agentSummaries?: AgentSummary[][];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [metric, setMetric] = useState<RecentMetric>("acs");
  const [trendRange, setTrendRange] = useState<string>("10");
  const [isolated, setIsolated] = useState<ReadonlySet<number>>(new Set());
  const [expanded, setExpanded] = useState<{ slot: number; pi: number } | null>(null);
  const [verdictOpen, setVerdictOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<"scoreboard" | "performance">("scoreboard");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("ranked");
  const [actFilter, setActFilter] = useState<string>(selectedActId ?? "all");
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [mapFilter, setMapFilter] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(10);
  // Older pages pulled on demand for the current mode filter.
  const [extraGames, setExtraGames] = useState<RecentGame[][]>(() => initialPlayers.map(() => []));
  const [nextPage, setNextPage] = useState(2);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreHasMore, setMoreHasMore] = useState(true);
  const [moreError, setMoreError] = useState<string | null>(null);
  // Lazily fetched match detail, keyed by match id + player label.
  const [details, setDetails] = useState<Record<string, MatchDetailState>>({});

  const playerKey = initialPlayers.map((p) => p.label).join("|");

  // Prop games + any on-demand pages, de-duplicated by match id, with lazily
  // fetched detail (perf, tags, round lines, scoreboard) overlaid once known.
  const players = useMemo(
    () =>
      initialPlayers.map((p, i) => {
        const extra = extraGames[i];
        let games = p.games;
        if (extra?.length) {
          const seen = new Set(games.map((g) => g.id));
          const merged = [...games];
          for (const g of extra) {
            if (!seen.has(g.id)) {
              seen.add(g.id);
              merged.push(g);
            }
          }
          games = merged;
        }
        games = games.map((g) => {
          const d = details[detailKey(g.id, p.label)];
          if (d?.status !== "done") return g;
          const perf = d.perf;
          return {
            ...g,
            perfScore: perf?.perfScore ?? null,
            perfGrade: perf?.perfGrade ?? null,
            econAvg: perf?.econAvg ?? null,
            abilityCasts: perf?.abilityCasts ?? null,
            firstBloods: perf?.firstBloods ?? 0,
            tags: perf?.tags ?? g.tags,
            roundLines: perf?.rounds ?? [],
            hasPerfDetail: perf != null,
            scoreboard: d.scoreboard ?? g.scoreboard,
          };
        });
        return { ...p, games };
      }),
    [initialPlayers, extraGames, details],
  );

  useEffect(() => {
    if (selectedActId) setActFilter(selectedActId);
  }, [selectedActId]);

  useEffect(() => {
    setVisibleCount(10);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- playerKey, not the merged list, identifies a new comparison
  }, [modeFilter, actFilter, agentFilter, roleFilter, mapFilter, playerKey]);

  useEffect(() => {
    setNextPage(2);
    setMoreHasMore(true);
    setMoreError(null);
  }, [modeFilter]);

  const onActChange = (next: string) => {
    setActFilter(next);
    if (selectedActId && baseParams !== undefined) {
      const params = new URLSearchParams(baseParams);
      if (next) params.set("act", next);
      router.push(`${pathname}?${params.toString()}`);
    }
  };

  const togglePlayer = (i: number) =>
    setIsolated((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const agentOptions = useMemo(() => {
    // Perf is only known for matches whose detail was loaded; average it for
    // single-player views (the filter is shared, so one number would be ambiguous).
    const perfByAgent = new Map<string, { sum: number; n: number }>();
    if (players.length === 1) {
      for (const g of players[0].games) {
        if (g.perfScore == null) continue;
        const cur = perfByAgent.get(g.agentName.toLowerCase()) ?? { sum: 0, n: 0 };
        cur.sum += g.perfScore;
        cur.n++;
        perfByAgent.set(g.agentName.toLowerCase(), cur);
      }
    }
    const byName = new Map<string, { name: string; imageUrl: string | null; count: number; perf: number | null }>();
    for (const p of players) {
      for (const g of p.games) {
        const cur = byName.get(g.agentName) ?? { name: g.agentName, imageUrl: g.agentImageUrl, count: 0, perf: null };
        cur.count++;
        if (!cur.imageUrl) cur.imageUrl = g.agentImageUrl;
        byName.set(g.agentName, cur);
      }
    }
    for (const entry of byName.values()) {
      const agg = perfByAgent.get(entry.name.toLowerCase());
      entry.perf = agg ? agg.sum / agg.n : null;
    }
    return [...byName.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [players]);

  const hasAny = players.some((p) => p.games.length > 0);

  // Distinct acts, newest first: server-provided full list when available
  // (same source as Agents tab), else acts present in the recent games.
  const seasonList = useMemo(() => {
    if (seasonOptions?.length) return seasonOptions;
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
      .map(([id, v]) => ({ id, short: v.short, lastPlayed: v.lastPlayed }))
      .sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed))
      .map(({ id, short }) => ({ id, short }));
  }, [players, seasonOptions]);

  const actSeasonId = actFilter === "all" ? null : actFilter;

  const mapOptions = useMemo(() => {
    const names = new Set<string>();
    for (const p of players) for (const g of p.games) names.add(g.map);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [players]);

  // Base pool after mode/act/map filters (map is shared-safe: both players
  // in a shared game played the same map). Agent filter applies on top for
  // the trend pool and, in multiplayer, switches the list from shared
  // games to each player's own games on that agent — comparing agent
  // performance across separate games, not requiring a shared game.
  const basePool: RecentGame[][] = useMemo(
    () =>
      players.map((p) =>
        p.games.filter(
          (g) =>
            modeMatches(g.mode, modeFilter) &&
            (actSeasonId == null || g.seasonId === actSeasonId) &&
            (mapFilter === "all" || g.map === mapFilter),
        ),
      ),
    [players, modeFilter, actSeasonId, mapFilter],
  );
  const poolGames: RecentGame[][] = useMemo(
    () =>
      basePool.map((list) =>
        list.filter(
          (g) =>
            (agentFilter === "all" || g.agentName === agentFilter) &&
            (roleFilter === "all" || agentRole(g.agentName) === roleFilter),
        ),
      ),
    [basePool, agentFilter, roleFilter],
  );

  const displayGames: RecentGame[][] = useMemo(() => {
    if (agentFilter !== "all" || roleFilter !== "all") return poolGames.map((list) => [...list].sort((a, b) => b.acs - a.acs).slice(0, visibleCount));
    if (players.length === 1) return [poolGames[0].slice(0, visibleCount)];
    // Multiplayer list (no agent selected): only matches everyone played together.
    const idSets = basePool.map((list) => new Set(list.map((g) => g.id).filter(Boolean)));
    const shared = new Set([...idSets[0]].filter((id) => idSets.every((s) => s.has(id))));
    return basePool.map((list) =>
      list
        .filter((g) => shared.has(g.id))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, visibleCount),
    );
  }, [poolGames, basePool, players.length, visibleCount, agentFilter, roleFilter]);

  // Fetch detail once per match + player when its row is expanded (the server
  // shares the match payload through KV, so the second player costs no units).
  useEffect(() => {
    if (!expanded) return;
    const g = displayGames[expanded.pi]?.[expanded.slot];
    const p = initialPlayers[expanded.pi];
    if (!g?.id || !p) return;
    const key = detailKey(g.id, p.label);
    if (details[key]) return;
    setDetails((prev) => ({ ...prev, [key]: { status: "loading" } }));
    void (async () => {
      try {
        const res = await fetch("/api/match-detail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ region: p.region, matchId: g.id, label: p.label }),
        });
        if (!res.ok) throw new Error("failed");
        const json = (await res.json()) as { perf: PerfInfo | null; scoreboard: MatchScoreboard | null };
        setDetails((prev) => ({ ...prev, [key]: { status: "done", perf: json.perf, scoreboard: json.scoreboard } }));
      } catch {
        setDetails((prev) => ({ ...prev, [key]: { status: "error" } }));
      }
    })();
  }, [expanded, displayGames, initialPlayers, details]);

  const retryDetail = (key: string) =>
    setDetails((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const sharedTotal = useMemo(() => {
    if (agentFilter !== "all" || roleFilter !== "all") return Math.max(0, ...poolGames.map((l) => l.length));
    if (players.length === 1) return poolGames[0]?.length ?? 0;
    const idSets = basePool.map((list) => new Set(list.map((g) => g.id).filter(Boolean)));
    return [...idSets[0]].filter((id) => idSets.every((s) => s.has(id))).length;
  }, [poolGames, basePool, players.length, agentFilter, roleFilter]);

  // Reveal already-fetched games first; once the current view is exhausted,
  // pull the next stored-matches page for the active mode filter.
  const loadMore = async () => {
    if (moreLoading) return;
    if (sharedTotal > visibleCount) {
      setVisibleCount((c) => c + 10);
      return;
    }
    if (!moreHasMore) return;
    setMoreLoading(true);
    setMoreError(null);
    try {
      const res = await fetch("/api/recent-more", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: modeFilter === "all" ? null : modeFilter === "ranked" ? "competitive" : "unrated",
          page: nextPage,
          players: initialPlayers.map((p) => ({ name: p.name, tag: p.tag, region: p.region })),
        }),
      });
      if (!res.ok) throw new Error("Could not load more matches.");
      const json = (await res.json()) as {
        players: { games: RecentGame[]; hasMore: boolean; error?: string }[];
      };
      setExtraGames((prev) =>
        prev.map((list, i) => {
          const page = json.players[i];
          if (!page) return list;
          const seen = new Set(list.map((g) => g.id));
          return [...list, ...page.games.filter((g) => !seen.has(g.id))];
        }),
      );
      setMoreHasMore(json.players.some((p) => p.hasMore));
      setNextPage((p) => p + 1);
      setVisibleCount((c) => c + 10);
      const firstError = json.players.find((p) => p.error)?.error;
      if (firstError) setMoreError(firstError);
    } catch {
      setMoreError("Could not load more matches.");
    } finally {
      setMoreLoading(false);
    }
  };

  // Form-trend series: each player's own pool (not just shared games),
  // narrowed by the time-range filter anchored to the newest stored game
  // so older pools don't filter to empty against wall-clock now.
  const trendPlayers: RecentPlayerInput[] = useMemo(() => {
    const poolPlayers = players.map((p, i) => ({ ...p, games: poolGames[i] ?? [] }));
    if (trendRange === "10") return poolPlayers.map((p) => ({ ...p, games: p.games.slice(0, 10) }));
    if (trendRange === "all") return poolPlayers;
    const all = poolPlayers.flatMap((p) => p.games);
    if (!all.length) return poolPlayers;
    const latest = all.reduce((a, g) => (g.startedAt > a.startedAt ? g : a), all[0]);
    const anchor = Date.parse(latest.startedAt);
    return poolPlayers.map((p) => ({
      ...p,
      games: p.games.filter((g) => {
        if (trendRange === "act") return g.seasonId === latest.seasonId;
        const days = trendRange === "week" ? 7 : trendRange === "month" ? 30 : 365;
        return Date.parse(g.startedAt) >= anchor - days * 86400000;
      }),
    }));
  }, [players, poolGames, trendRange]);
  const trendRangeLabel =
    { "10": "LAST 10", week: "LAST WEEK", month: "LAST MONTH", year: "LAST YEAR", act: "THIS ACT", all: "ALL SEASONS" }[trendRange] ?? "LAST 10";
  const sharedEmpty =
    agentFilter !== "all" || roleFilter !== "all" ? poolGames.every((l) => l.length === 0) : players.length > 1 && displayGames[0].length === 0;

  // Agent verdict from all-history summaries (current mode scope): who is
  // better on the selected agent across their own games, not shared ones.
  const agentVerdict = (() => {
    if (agentFilter === "all" || !agentSummaries) return null;
    const splits: (ModeSplit | null)[] = players.map((_, pi) => {
      const s = agentSummaries[pi]?.find((x) => x.name.toLowerCase() === agentFilter.toLowerCase()) ?? null;
      if (!s) return null;
      return modeFilter === "ranked"
        ? s.competitive
        : modeFilter === "unranked"
          ? s.unrated
          : { games: s.games, wins: s.wins, winPct: s.winPct, acs: s.acs, kd: s.kd, kda: s.kda, adr: s.adr, hsPct: s.hsPct };
    });
    const scores = splits.map((sp) => (sp && sp.games > 0 ? agentPerformanceIndex(sp) : null));
    const present = scores.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0);
    let winner: number | null = null;
    if (present.length === 1 && splits[present[0]]!.games >= 3) winner = present[0];
    else if (present.length > 1) {
      const max = Math.max(...present.map((i) => scores[i]!));
      const tops = present.filter((i) => scores[i] === max);
      if (tops.length === 1) winner = tops[0];
    }
    return { splits, winner };
  })();
  const slots = Array.from({ length: Math.max(0, ...displayGames.map((g) => g.length)) }, (_, i) => i);

  const slotDateOf = (slot: number) => displayGames.map((g) => g[slot]?.date).find((d) => d) ?? "";
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const dayLabel = (iso: string) => {
    const [, m, d] = iso.split("-");
    return `${MONTHS[Number(m) - 1] ?? ""} ${Number(d) ?? ""}`.trim();
  };
  const dayAgg = new Map<string, { w: number; l: number; games: number; rr: number; hasRr: boolean }>();
  for (const slot of slots) {
    const d = slotDateOf(slot);
    if (!d) continue;
    const agg = dayAgg.get(d) ?? { w: 0, l: 0, games: 0, rr: 0, hasRr: false };
    for (const list of displayGames) {
      const g = list[slot];
      if (!g) continue;
      agg.games++;
      if (g.won) agg.w++;
      else agg.l++;
      if (g.rrChange !== null) {
        agg.rr += g.rrChange;
        agg.hasRr = true;
      }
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

  const labelCls = "font-pixel block text-xl leading-none tracking-[0.18em] text-zinc-500 mb-1.5";

  return (
    <div>
      {/* Filters: mode + act */}
      <div className="flex flex-wrap items-end gap-3 lg:flex-nowrap">
        <div className="min-w-[140px] flex-1 sm:min-w-0 sm:flex-none">
          <span className={labelCls}>MODE</span>
          <ModeSelect value={modeFilter} onChange={setModeFilter} wrapperClassName="w-full sm:w-32" />
        </div>
        <div className="min-w-[140px] flex-1 sm:min-w-0 sm:flex-none">
          <span className={labelCls}>PLAYERS</span>
          <PlayerSelect
            players={players}
            isolated={isolated}
            onToggle={togglePlayer}
            onAll={() => setIsolated(new Set())}
            wrapperClassName="w-full sm:w-40"
          />
        </div>
        <div className="min-w-[140px] flex-1 sm:min-w-0 sm:flex-none">
          <span className={labelCls}>AGENT</span>
          <AgentSelect agents={agentOptions} pxAgents={pxAgents} value={agentFilter} onChange={setAgentFilter} wrapperClassName="w-full sm:w-40" />
        </div>
        <div className="min-w-[140px] flex-1 sm:min-w-0 sm:flex-none">
          <span className={labelCls}>ROLE</span>
          <MenuSelect
            ariaLabel="Role"
            value={roleFilter}
            onChange={setRoleFilter}
            wrapperClassName="w-full sm:w-40"
            options={[
              { value: "all", label: "ALL ROLES" },
              ...ROLES.map((r) => ({ value: r, label: r.toUpperCase(), imageUrl: roleIconUrl(r), bareImage: true, invertible: true })),
            ]}
          />
        </div>
        <div className="min-w-[140px] flex-1 sm:min-w-0 sm:flex-none">
          <span className={labelCls}>MAP</span>
          <MenuSelect
            ariaLabel="Map"
            value={mapFilter}
            onChange={setMapFilter}
            wrapperClassName="w-full sm:w-40"
            options={[{ value: "all", label: "ALL MAPS" }, ...mapOptions.map((m) => ({ value: m, label: m.toUpperCase() }))]}
          />
        </div>
        <div className="min-w-[140px] flex-1 sm:ml-auto sm:w-auto sm:min-w-0 sm:flex-none">
          <span className={`${labelCls} sm:text-right`}>SEASON / ACT</span>
          <MenuSelect
            ariaLabel="Season / act"
            value={actFilter}
            onChange={onActChange}
            wrapperClassName="w-full sm:w-32"
            options={[
              ...(selectedActId ? [] : [{ value: "all", label: "ALL ACTS" }]),
              ...seasonList.map((s) => ({ value: s.id, label: s.short.toUpperCase() })),
            ]}
          />
        </div>
      </div>

      {agentFilter !== "all" && agentVerdict && (
        <div className="px-card mt-4 p-4">
          <button
            type="button"
            onClick={() => setVerdictOpen((o) => !o)}
            aria-expanded={verdictOpen}
            className="flex w-full items-center gap-4 text-left"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pxAgents.includes(agentSlug(agentFilter)) ? agentPxUrl(agentFilter) : (agentOptions.find((a) => a.name === agentFilter)?.imageUrl ?? undefined)}
              alt={agentFilter}
              className="h-14 w-14 shrink-0 object-contain"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-sm leading-[1.6]">
                BETTER {agentFilter.toUpperCase()}:{" "}
                <span className="text-pix">{agentVerdict.winner != null ? players[agentVerdict.winner].label : "—"}</span>
              </span>
              <span className="mt-1 block truncate font-pixel text-lg leading-tight text-zinc-400">
                {players
                  .map((p, pi) => {
                    const sp = agentVerdict.splits[pi];
                    return sp && sp.games > 0
                      ? `${p.label} — ${Math.round(sp.acs)} ACS · ${sp.kd.toFixed(2)} K/D · ${Math.round(sp.winPct)}% WR (${sp.games}g)`
                      : `${p.label} — no ${agentFilter} games`;
                  })
                  .join("  ·  ")}
              </span>
            </span>
            <span aria-hidden className={`font-pixel text-3xl leading-none text-zinc-300 transition-transform ${verdictOpen ? "rotate-90" : ""}`}>
              ▸
            </span>
          </button>
          {verdictOpen && (
            <div className="mt-4 space-y-4 border-t-[3px] border-line pt-4">
              {[
                { label: "ACS", vals: agentVerdict.splits.map((s) => s?.acs ?? 0), max: 400, format: (v: number) => `${Math.round(v)}` },
                { label: "K/D", vals: agentVerdict.splits.map((s) => s?.kd ?? 0), max: 2, format: (v: number) => v.toFixed(2) },
                { label: "WIN %", vals: agentVerdict.splits.map((s) => s?.winPct ?? 0), max: 100, format: (v: number) => `${Math.round(v)}%` },
                { label: "HEADSHOT %", vals: agentVerdict.splits.map((s) => s?.hsPct ?? 0), max: 50, format: (v: number) => `${Math.round(v)}%` },
              ].map((m) => (
                <div key={m.label}>
                  <p className="font-pixel text-lg leading-none tracking-[0.2em] text-zinc-500 mb-1.5">{m.label}</p>
                  <div className="space-y-1">
                    {players.map((p, pi) => {
                      const sp = agentVerdict.splits[pi];
                      const v = m.vals[pi];
                      const has = !!sp && sp.games > 0;
                      const best = has && v === Math.max(...m.vals) && m.vals.filter((x) => x === Math.max(...m.vals)).length === 1;
                      return (
                        <div key={pi} className="flex items-center gap-2 sm:gap-3" style={{ opacity: has ? 1 : 0.3 }}>
                          <span className="w-24 sm:w-32 shrink-0 truncate font-pixel text-lg" style={{ color: p.color }}>
                            {p.name}
                          </span>
                          <div className="h-3 flex-1 border border-line bg-ink">
                            <div className="h-full" style={{ width: has ? `${Math.min(100, (v / m.max) * 100)}%` : "0%", backgroundColor: p.color }} />
                          </div>
                          <span className={`w-16 shrink-0 text-right font-pixel text-lg tabular-nums ${best ? "text-pix" : "text-zinc-300"}`}>
                            {has ? m.format(v) : "—"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {sharedEmpty ? (
        <div className="mt-5 border border-line bg-panel p-6 text-center">
          <p className="font-display text-sm sm:text-base leading-[1.6]">
            {agentFilter !== "all"
              ? `NO GAMES ON ${agentFilter.toUpperCase()} IN THIS SCOPE`
              : roleFilter !== "all"
                ? `NO ${roleFilter.toUpperCase()} GAMES IN THIS SCOPE`
                : "NO SHARED GAMES IN THIS SCOPE"}
          </p>
          <p className="text-sm text-zinc-400 mt-2 max-w-md mx-auto">
            {agentFilter !== "all" || roleFilter !== "all" ? (
              <>Broaden the filters to see games on other agents.</>
            ) : (
              <>
                These players haven&apos;t queued together in stored {modeFilter === "ranked" ? "ranked" : modeFilter === "unranked" ? "unrated" : ""} games
                {actFilter !== "all" ? " this act" : ""} yet. Broaden the filters to see their solo recent form instead.
              </>
            )}
          </p>
          <p className="text-xs text-zinc-600 mt-2">
            Tip: compare one player alone to see their full match list, tracker-style.
          </p>
        </div>
      ) : (
        <>
          {/* Per-game rows, grouped by day */}
          <div className="mt-6 space-y-2">
            {slots.map((slot) => {
              const gamesAtSlot = displayGames.map((list) => list[slot] ?? null);
              const present = gamesAtSlot.filter(Boolean) as RecentGame[];
              const ids = present.map((g) => g.id).filter(Boolean);
              const sameGame = ids.length >= 2 && new Set(ids).size < ids.length;
              const date = slotDateOf(slot);
              const panelPi = expanded?.slot === slot ? expanded.pi : null;
              const panelGame = panelPi != null ? gamesAtSlot[panelPi] : null;
              const panelPlayer = panelPi != null ? players[panelPi] : null;
              const panelKey = panelGame?.id && panelPlayer ? detailKey(panelGame.id, panelPlayer.label) : null;
              const panelDetail = panelKey ? details[panelKey] : undefined;
              const isGroupStart = slot === 0 || date !== slotDateOf(slot - 1);
              const agg = date ? dayAgg.get(date) : undefined;
              const board = panelGame?.scoreboard ?? null;
              const boardPosByPlayer = board
                ? new Map([...board.teams.flatMap((t) => t.players)].sort((a, b) => b.combatScore - a.combatScore).map((sp, idx) => [sp, idx + 1] as const))
                : new Map();
              return (
                <div key={slot}>
                  {isGroupStart && date && (
                    <div className="flex items-baseline justify-between px-1 pb-2 pt-4 first:pt-0">
                      <span className="font-display text-xs leading-none">{dayLabel(date)}</span>
                      {agg && (
                        <span className="font-pixel text-lg leading-none tracking-widest text-zinc-400">
                          {agg.games} {agg.games === 1 ? "GAME" : "GAMES"}
                          {agg.hasRr && (
                            <>
                              <span className="text-zinc-600"> · </span>
                              <span className={agg.rr >= 0 ? "text-win" : "text-lose"}>
                                {agg.rr >= 0 ? `+${agg.rr}` : agg.rr} RR
                              </span>
                            </>
                          )}
                          <span className="text-zinc-600"> · </span>
                          <span className="text-win">{agg.w}W</span>
                          <span className="text-zinc-600"> {"//"} </span>
                          <span className="text-lose">{agg.l}L</span>
                        </span>
                      )}
                    </div>
                  )}
                  <div className="px-card relative overflow-hidden">
                    <div className={`relative ${sameGame ? "pr-7" : ""}`}>
                      {players.map((p, pi) => {
                        const g = gamesAtSlot[pi];
                        const dim = isolated.size > 0 && !isolated.has(pi);
                        if (!g) {
                          return (
                            <div key={pi} className="flex items-center gap-3 border-t border-line px-3 sm:px-4 py-2 text-xs text-zinc-600" style={{ opacity: dim ? 0.25 : 1 }}>
                              <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-md bg-ink border border-line shrink-0" />
                              <span className="truncate">{p.name}: no game in this slot</span>
                            </div>
                          );
                        }
                        const kd = g.deaths ? g.kills / g.deaths : g.kills;
                        const dd = g.rounds ? (g.damageMade - g.damageReceived) / g.rounds : 0;
                        const boardPos = g.scoreboard
                          ? [...g.scoreboard.teams.flatMap((t) => t.players)].sort((a, b) => b.combatScore - a.combatScore).findIndex((sp) => sp.name.toLowerCase() === p.name.toLowerCase()) + 1
                          : 0;
                        return (
                          <div
                            key={pi}
                            onClick={() => {
                              setExpanded((prev) => (prev?.slot === slot && prev?.pi === pi ? null : { slot, pi }));
                              setDetailTab("scoreboard");
                            }}
                            className="group relative flex flex-wrap sm:flex-nowrap cursor-pointer items-center gap-x-2 gap-y-1.5 sm:gap-3 border-t border-line px-3 py-2 transition-colors hover:bg-ink/50"
                            style={{
                              background: g.won ? "color-mix(in srgb, var(--color-win) 7%, transparent)" : "color-mix(in srgb, var(--color-lose) 7%, transparent)",
                              opacity: dim ? 0.18 : 1,
                            }}
                          >
                            <span
                              className="absolute inset-y-0 left-0 w-1"
                              style={{ backgroundColor: g.won ? "var(--color-win)" : "var(--color-lose)" }}
                            />
                            <div className="flex w-14 shrink-0 justify-center sm:w-20">
                              {g.agentImageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={imgSrc(pxAgents, g.agentName, g.agentImageUrl)}
                                  alt={g.agentName}
                                  className={`h-11 w-11 sm:h-14 sm:w-14 object-contain shrink-0 transition-transform duration-150 group-hover:scale-110 ${pxAgents.includes(agentSlug(g.agentName)) ? "" : "bg-ink border border-line"}`}
                                  loading="lazy"
                                />
                              ) : (
                                <span className="h-11 w-11 sm:h-14 sm:w-14 bg-ink border border-line shrink-0" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 sm:flex-none sm:w-[260px]">
                              <p className="flex min-w-0 items-center gap-2 font-pixel text-base sm:text-lg leading-none">
                                <span className="min-w-0 truncate" style={{ color: p.color }}>
                                  {p.name}
                                  {modeFilter === "all" && g.mode.toLowerCase() !== "competitive" ? ` · ${g.mode}` : ""}
                                </span>
                                <span className="shrink-0 font-pixel text-xs sm:text-sm leading-none whitespace-nowrap text-zinc-500">
                                  {timeAgo(g.startedAt)} · {new Date(g.startedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                                </span>
                              </p>
                              <p className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="min-w-0 truncate font-pixel text-xl sm:text-2xl leading-none">{g.map}</span>
                                {boardPos > 1 && (
                                  <span className="shrink-0 font-pixel text-lg sm:text-xl leading-none text-pix">#{boardPos}</span>
                                )}
                                {(g.hasPerfDetail || boardPos === 1) && <InlineBadges g={g} mvp={boardPos === 1} />}
                              </p>
                            </div>
                            {/* Mobile only: result at top-right of the row; wrapped stats line starts at K/D. */}
                            <div className="ml-auto w-[60px] shrink-0 text-right sm:hidden">
                              <p className="whitespace-nowrap font-pixel text-sm leading-none" style={{ color: g.won ? "var(--color-win)" : "var(--color-lose)" }}>
                                {g.won ? "VICTORY" : "DEFEAT"}
                              </p>
                              <p className="font-pixel text-base tabular-nums text-zinc-100">{g.roundScore.replace("-", " : ")}</p>
                            </div>
                            <div className="order-last flex w-full min-w-0 items-center justify-between gap-2 sm:order-none sm:w-auto sm:flex-1">
                              <div className="hidden w-[60px] shrink-0 sm:block sm:w-20">
                                <p className="whitespace-nowrap font-pixel text-sm leading-none sm:text-xl" style={{ color: g.won ? "var(--color-win)" : "var(--color-lose)" }}>
                                  {g.won ? "VICTORY" : "DEFEAT"}
                                </p>
                                <p className="font-pixel text-base tabular-nums text-zinc-100 sm:text-xl">{g.roundScore.replace("-", " : ")}</p>
                              </div>
                              <div className="w-10 shrink-0 text-right">
                                <StatCol label="K/D" value={kd.toFixed(1)} className={kd >= 1 ? "text-win" : "text-lose"} />
                              </div>
                              <div className="block sm:hidden md:block min-w-0 flex-[1.7] md:flex-none md:w-[124px]">
                                <div className="grid grid-cols-[1.15rem_0.5rem_1.15rem_0.5rem_1.15rem] justify-end font-pixel text-xs sm:text-base leading-none tracking-wide text-zinc-500 sm:grid-cols-[2rem_0.75rem_2rem_0.75rem_2rem]">
                                  <span className="text-center">K</span>
                                  <span aria-hidden />
                                  <span className="text-center">D</span>
                                  <span aria-hidden />
                                  <span className="text-center">A</span>
                                </div>
                                <div className="grid grid-cols-[1.15rem_0.5rem_1.15rem_0.5rem_1.15rem] justify-end whitespace-nowrap font-pixel text-sm sm:text-xl leading-tight tabular-nums text-zinc-100 sm:grid-cols-[2rem_0.75rem_2rem_0.75rem_2rem]">
                                  <span className="text-center">{g.kills}</span>
                                  <span className="text-center text-zinc-600">/</span>
                                  <span className="text-center">{g.deaths}</span>
                                  <span className="text-center text-zinc-600">/</span>
                                  <span className="text-center">{g.assists}</span>
                                </div>
                              </div>
                              <div className="block sm:hidden lg:block min-w-0 flex-1 lg:flex-none lg:w-12 text-right">
                                <StatCol label="HS%" value={`${Math.round(g.hsPct)}`} className="text-zinc-100" />
                              </div>
                              <div className="hidden lg:block lg:w-12 lg:shrink-0 text-right">
                                <StatCol label="DDΔ" value={`${dd >= 0 ? "+" : ""}${Math.round(dd)}`} className="text-zinc-100" />
                              </div>
                              <div className="min-w-0 flex-1 sm:flex-none sm:w-10 text-right">
                                <StatCol label="ACS" value={Math.round(g.acs).toString()} className="text-zinc-100" />
                              </div>
                              <div className="min-w-0 flex-1 sm:flex-none sm:w-10 text-right">
                                <p className="font-pixel text-xs sm:text-base leading-none tracking-wide sm:tracking-widest text-zinc-500">RANK</p>
                                <div className="flex h-5 items-center justify-end sm:h-7">
                                  {g.tierIconUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={g.tierIconUrl} alt="" className="h-5 w-5 sm:h-6 sm:w-6 object-contain" loading="lazy" />
                                  ) : (
                                    <p className="font-pixel text-base sm:text-xl leading-tight text-zinc-600">—</p>
                                  )}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1 sm:flex-none sm:w-[72px] text-right">
                                <StatCol
                                  label={g.perfScore != null ? "PERF" : "SCORE"}
                                  value={g.perfScore != null ? Math.round(g.perfScore).toString() : g.score.toLocaleString()}
                                  className="text-zinc-100"
                                  suffix={
                                    g.rrChange !== null ? (
                                      <span
                                        className={`ml-1 align-top text-[10px] sm:text-xs ${g.rrChange >= 0 ? "text-win" : "text-lose"}`}
                                        title={g.rrAfter !== null ? `${g.rrAfter} RR` : undefined}
                                      >
                                        {g.rrChange >= 0 ? `+${g.rrChange}` : g.rrChange}
                                      </span>
                                    ) : undefined
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {sameGame && (
                        <div aria-hidden className="bg-strip absolute inset-y-0 right-0 flex w-6 items-center justify-center">
                          <span className="strip-text rotate-180 font-pixel text-base leading-none tracking-[0.25em] whitespace-nowrap [writing-mode:vertical-rl]">
                            SAME GAME
                          </span>
                        </div>
                      )}
                    </div>

                    {panelPi != null && panelGame && (
                      <>
                      <div className="flex gap-5 border-b-[3px] border-line px-4 pt-3" role="tablist" aria-label="Match detail">
                        {(
                          [
                            ["scoreboard", "SCOREBOARD"],
                            ["performance", "PERFORMANCE"],
                          ] as const
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={detailTab === key}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailTab(key);
                            }}
                            className={`-mb-[3px] border-b-4 px-1 pb-2 font-pixel text-lg sm:text-xl leading-none ${
                              detailTab === key ? "border-pix text-zinc-100" : "border-transparent text-zinc-500 hover:text-zinc-200"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                        {board?.durationMs ? (
                          <span className="ml-auto pb-2 font-pixel text-base sm:text-lg leading-none text-zinc-500">
                            {Math.floor(board.durationMs / 60000)}:{String(Math.floor((board.durationMs % 60000) / 1000)).padStart(2, "0")}
                          </span>
                        ) : null}
                      </div>
                      {panelDetail?.status === "loading" && (
                        <p className="px-4 pt-3 font-pixel text-lg leading-none text-zinc-500">LOADING MATCH DETAIL…</p>
                      )}
                      {panelDetail?.status === "error" && (
                        <div className="flex items-center gap-3 px-4 pt-3">
                          <p className="font-pixel text-lg leading-none text-valorant">Could not load match detail.</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (panelKey) retryDetail(panelKey);
                            }}
                            className="px-menu px-2 py-1 font-pixel text-base leading-none hover:border-pix"
                          >
                            RETRY
                          </button>
                        </div>
                      )}
                      {detailTab === "scoreboard" ? (
                        board ? (
                          <div className="px-4 pb-4 pt-3" onClick={(e) => e.stopPropagation()} title={`Game ID: ${board.matchId}`}>
                            <div className="grid gap-3 sm:grid-cols-2">
                              {[...board.teams]
                                .sort((a, b) => {
                                  const aHas = a.players.some((x) => x.name.toLowerCase() === players[0].name.toLowerCase()) ? 1 : 0;
                                  const bHas = b.players.some((x) => x.name.toLowerCase() === players[0].name.toLowerCase()) ? 1 : 0;
                                  return bHas - aHas;
                                })
                                .map((team, ti) => (
                                <div key={ti} className="border-[3px] border-line bg-panel p-3" style={{ opacity: team.won ? 1 : 0.8 }}>
                                  <div className="flex items-baseline justify-between gap-2 mb-2">
                                    <p className="font-pixel text-lg sm:text-xl leading-none" style={{ color: team.won ? "var(--color-win)" : "var(--color-lose)" }}>
                                      {team.won ? "VICTORY" : "DEFEAT"}
                                    </p>
                                    <span className="flex shrink-0 items-center gap-1.5 font-pixel text-base sm:text-lg leading-none text-zinc-400">
                                      {team.avgTierIconUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={team.avgTierIconUrl} alt={team.avgTierName ?? ""} className="h-5 w-5 sm:h-6 sm:w-6 object-contain" loading="lazy" />
                                      )}
                                      {team.avgTierName ? `AVG ${team.avgTierName.toUpperCase()}` : ""}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-[20px_32px_minmax(0,1fr)_52px_76px_36px] sm:grid-cols-[24px_36px_minmax(0,1fr)_56px_88px_40px] items-center gap-1 sm:gap-2 py-1.5 pl-3 pr-1.5 font-pixel text-sm sm:text-base leading-none tracking-normal text-zinc-500">
                                    <span>#</span>
                                    <span>AGENT</span>
                                    <span className="min-w-0 truncate">PLAYER</span>
                                    <span className="text-right">PERF</span>
                                    <span className="text-right">K/D/A</span>
                                    <span className="text-right">ACS</span>
                                  </div>
                                  <ul className="space-y-1.5 font-pixel text-base sm:text-lg leading-none">
                                    {team.players.map((sp, si) => {
                                      const comparedIdx = players.findIndex((p) => p.name.toLowerCase() === sp.name.toLowerCase());
                                      return (
                                        <li
                                          key={si}
                                          title={`Game ID: ${board.matchId}`}
                                          className={`group relative grid grid-cols-[20px_32px_minmax(0,1fr)_52px_76px_36px] sm:grid-cols-[24px_36px_minmax(0,1fr)_56px_88px_40px] items-center gap-1 sm:gap-2 rounded py-1 pl-3 pr-1.5 transition-colors hover:bg-ink/50 ${comparedIdx >= 0 ? "bg-ink/60 font-bold" : ""}`}
                                        >
                                          {comparedIdx >= 0 && (
                                            <span
                                              className="absolute inset-y-0 left-0 w-1 rounded-full"
                                              style={{ backgroundColor: players[comparedIdx].color }}
                                            />
                                          )}
                                          <span className="font-pixel text-sm sm:text-base text-zinc-500">{boardPosByPlayer.get(sp)}</span>
                                          {sp.agentImageUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={imgSrc(pxAgents, sp.agentName, sp.agentImageUrl)} alt={sp.agentName} className={`h-6 w-6 sm:h-7 sm:w-7 object-contain shrink-0 transition-transform duration-150 group-hover:scale-110 ${pxAgents.includes(agentSlug(sp.agentName)) ? "" : "bg-ink"}`} loading="lazy" />
                                          ) : (
                                            <span className="h-7 w-7 rounded-full bg-ink border border-line shrink-0" />
                                          )}
                                          <span className="flex min-w-0 items-center gap-1">
                                            {si === 0 && (
                                              <BadgeImg src="/badges/set/mvp-crown.png" alt="Team MVP" tip="Team MVP" sizeClass="h-4 w-4" />
                                            )}
                                            <a
                                              href={`/result?p=${encodeURIComponent(sp.tag ? `${sp.name}#${sp.tag}` : sp.name)}`}
                                              className="min-w-0 truncate hover:text-zinc-100 hover:underline underline-offset-2"
                                              title={`Game ID: ${board.matchId} — view ${sp.name}'s profile`}
                                            >
                                              {sp.name}
                                            </a>
                                            {sp.tierIconUrl && (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img src={sp.tierIconUrl} alt="" className="h-4 w-4 shrink-0 object-contain" loading="lazy" />
                                            )}
                                          </span>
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
                        ) : (
                          <p className="px-4 py-4 font-pixel text-xl text-zinc-500">
                            {panelDetail?.status === "loading"
                              ? "Loading scoreboard…"
                              : panelDetail?.status === "error"
                                ? "Scoreboard unavailable."
                                : "No scoreboard stored for this match."}
                          </p>
                        )
                      ) : (
                      <div className="px-4 pb-4 pt-3" onClick={(e) => e.stopPropagation()}>
                        <div className="space-y-1">
                          {players.map((p, pi) => {
                            const g = gamesAtSlot[pi];
                            if (!g) return null;
                            return (
                              <div key={pi}>
                                <p className="font-pixel text-lg leading-tight">
                                  <span style={{ color: p.color }}>{p.label}</span>{" "}
                                  <span className="text-zinc-400">
                                    · {g.agentName} on {g.map} · rounds {g.roundScore} · {g.kills}/{g.deaths}/{g.assists}
                                    {g.hasPerfDetail && g.firstBloods > 0 ? ` · ${g.firstBloods} first bloods` : ""}
                                    {g.perfGrade ? ` · grade ${g.perfGrade}` : ""}
                                  </span>
                                </p>
                                {g.roundLines.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap gap-1" aria-label={`Rounds for ${p.label}`}>
                                    {g.roundLines.map((r, ri) => (
                                      <span
                                        key={ri}
                                        title={`Round ${ri + 1}: ${r.kills} kill${r.kills === 1 ? "" : "s"} — ${r.won ? "won" : "lost"}`}
                                        className={`flex h-6 w-6 items-center justify-center border font-pixel text-xs leading-none tabular-nums ${
                                          r.won
                                            ? "border-win/60 bg-win/10 text-win"
                                            : "border-lose/60 bg-lose/10 text-lose"
                                        } ${r.kills >= 3 ? "font-bold opacity-100" : "opacity-75"}`}
                                      >
                                        {r.kills}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-4 space-y-4">
                          {DETAIL_METRICS.filter(
                            (m) =>
                              ["PERF SCORE", "COMBAT SCORE", "ACS", "K/D", "ADR", "HEADSHOT %", "DMG DIFF", "ECON / ROUND", "ABILITY CASTS"].includes(m.label) &&
                              (!m.perfOnly || gamesAtSlot.some((x) => x?.hasPerfDetail)),
                          ).map((m) => {
                            const signed = m.label === "DMG DIFF";
                            const vals = gamesAtSlot.map((x) => (x ? m.get(x) : null));
                            const present = vals.filter((v): v is number => v != null && (signed || v >= 0));
                            const maxAbs = Math.max(10, ...present.map((v) => Math.abs(v)));
                            const maxVal = Math.max(...present, 0.0001);
                            const best = m.lowerIsBetter ? Math.min(...present) : Math.max(...present);
                            return (
                              <div key={m.label}>
                                <p className="font-pixel text-lg leading-none tracking-[0.2em] text-zinc-500 mb-1.5">{m.label}</p>
                                <div className="space-y-1">
                                  {players.map((p, pi) => {
                                    const g = gamesAtSlot[pi];
                                    const v = vals[pi];
                                    const has = !!g && v != null && (signed || v >= 0);
                                    return (
                                      <div key={pi} className="flex items-center gap-2 sm:gap-3" style={{ opacity: g ? 1 : 0.3 }}>
                                        <span className="w-24 sm:w-32 shrink-0 truncate font-pixel text-lg" style={{ color: p.color }}>
                                          {p.name}
                                        </span>
                                        {signed && has ? (
                                          <div className="relative h-3 flex-1 border border-line bg-ink">
                                            <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-zinc-500" />
                                            <div
                                              className="absolute inset-y-0"
                                              style={{
                                                width: `${Math.min(100, (Math.abs(v!) / maxAbs) * 100) / 2}%`,
                                                left: v! >= 0 ? "50%" : `${50 - Math.min(100, (Math.abs(v!) / maxAbs) * 100) / 2}%`,
                                                backgroundColor: p.color,
                                              }}
                                            />
                                          </div>
                                        ) : (
                                          <div className="h-3 flex-1 border border-line bg-ink">
                                            <div className="h-full" style={{ width: has ? `${Math.min(100, (v! / maxVal) * 100)}%` : "0%", backgroundColor: p.color }} />
                                          </div>
                                        )}
                                        <span className={`w-16 shrink-0 text-right font-pixel text-lg tabular-nums ${has && v === best && present.length > 1 ? "text-pix" : "text-zinc-300"}`}>
                                          {has ? m.format(v!) : "—"}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      )}
                                              </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {(sharedTotal > visibleCount || moreHasMore) && (
            <button
              type="button"
              onClick={loadMore}
              disabled={moreLoading}
              className="px-card mt-4 w-full py-3 font-pixel text-xl hover:border-pix disabled:opacity-60"
            >
              {moreLoading ? "LOADING…" : "LOAD MORE ▸"}
            </button>
          )}
          {moreError && (
            <p className="mt-2 text-center font-pixel text-lg text-valorant">{moreError}</p>
          )}

          {/* Form trend — optional, below the match list */}
          <div className="mt-8">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <p className="font-display text-sm">FORM TREND</p>
              <div className="flex items-end gap-3">
                <MenuSelect
                  ariaLabel="Trend time range"
                  value={trendRange}
                  onChange={setTrendRange}
                  wrapperClassName="w-44"
                  options={[
                    { value: "10", label: "LAST 10" },
                    { value: "week", label: "LAST WEEK" },
                    { value: "month", label: "LAST MONTH" },
                    { value: "year", label: "LAST YEAR" },
                    { value: "act", label: "THIS ACT" },
                    { value: "all", label: "ALL SEASONS" },
                  ]}
                />
                <MenuSelect
                  ariaLabel="Trend metric"
                  value={metric}
                  onChange={(v) => setMetric(v as RecentMetric)}
                  wrapperClassName="w-36"
                  options={(Object.keys(METRIC_LABELS) as RecentMetric[]).map((m) => ({ value: m, label: METRIC_LABELS[m] }))}
                />
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-5">
              <section className="px-card p-4 sm:p-5 lg:col-span-3">
                <h3 className="font-pixel text-lg leading-none tracking-[0.2em] text-zinc-500 mb-2">{trendRangeLabel} — {METRIC_LABELS[metric]}</h3>
                <TrendChart players={trendPlayers} metric={metric} isolated={isolated} />
              </section>
              <section className="px-card p-4 sm:p-5 lg:col-span-2">
                <h3 className="font-pixel text-lg leading-none tracking-[0.2em] text-zinc-500 mb-3">FIRST 5 VS LAST 5 — {METRIC_LABELS[metric]}</h3>
                <HalfSplit players={trendPlayers} metric={metric} isolated={isolated} />
                <p className="mt-3 text-[11px] text-zinc-600">Recent 5 = their 5 newest games. Previous 5 = the five before that.</p>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
