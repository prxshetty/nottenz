import type { StoredMatch } from "./henrik";
import type { RecentGame } from "./types";

export type RecentMetric = "acs" | "kd" | "adr";

export function metricValue(g: RecentGame, metric: RecentMetric): number {
  if (metric === "acs") return g.acs;
  if (metric === "adr") return g.adr;
  return g.deaths ? g.kills / g.deaths : g.kills;
}

export interface PerfInfo {
  perfScore: number | null;
  perfGrade: string | null;
  econAvg: number | null;
  abilityCasts: number | null;
  firstBloods: number;
}

/**
 * Pure indexer over a Henrik v4 matches payload: match_id -> performance info
 * for one player (puuid). Defensive against missing/null fields.
 */
export function indexPerformance(raw: unknown, puuid: string): Map<string, PerfInfo> {
  const map = new Map<string, PerfInfo>();
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) return map;
  for (const m of data) {
    if (!m || typeof m !== "object") continue;
    const matchId = (m as any).metadata?.match_id;
    const players = (m as any).players;
    if (typeof matchId !== "string" || !Array.isArray(players)) continue;
    const me = players.find((p: any) => p?.puuid === puuid);
    if (!me) continue;
    const perf = me.performance ?? {};
    const casts = me.ability_casts ?? {};
    const castTotal = [casts.grenade, casts.ability1, casts.ability2, casts.ultimate].reduce(
      (a: number, v: unknown) => a + (typeof v === "number" ? v : 0),
      0,
    );
    let firstBloods = 0;
    const rounds = (m as any).rounds;
    if (Array.isArray(rounds)) {
      for (const r of rounds) {
        if (r?.first_blood?.puuid === puuid) firstBloods++;
      }
    }
    map.set(matchId, {
      perfScore: typeof perf.score === "number" ? perf.score : null,
      perfGrade: typeof perf.ratings?.grade === "string" ? perf.ratings.grade : null,
      econAvg: typeof me.economy?.spent?.average === "number" ? me.economy.spent.average : null,
      abilityCasts: castTotal > 0 ? castTotal : null,
      firstBloods,
    });
  }
  return map;
}

/**
 * Summarize the most recent stored matches (input assumed newest-first).
 * Independent of the comparison window — always the player's last N games.
 */
export function summarizeRecentGames(
  matches: StoredMatch[],
  limit = 10,
  perfMap?: Map<string, PerfInfo>,
): RecentGame[] {
  const out: RecentGame[] = [];
  for (const m of matches) {
    if (out.length >= limit) break;
    const s = m.stats;
    if (!s || typeof s.kills !== "number") continue;
    const rounds = m.teams.red + m.teams.blue;
    const won = (s.team === "Blue" && m.teams.blue > m.teams.red) || (s.team === "Red" && m.teams.red > m.teams.blue);
    const playerRounds = rounds;
    const teamScore = s.team === "Blue" ? m.teams.blue : m.teams.red;
    const oppScore = s.team === "Blue" ? m.teams.red : m.teams.blue;
    const shots = s.shots.head + s.shots.body + s.shots.leg;
    const perf = (m.meta.id && perfMap?.get(m.meta.id)) || null;
    out.push({
      id: m.meta.id ?? "",
      date: (m.meta.started_at ?? "").slice(0, 10),
      startedAt: m.meta.started_at ?? "",
      mode: m.meta.mode ?? "Competitive",
      score: s.score ?? 0,
      perfScore: perf?.perfScore ?? null,
      perfGrade: perf?.perfGrade ?? null,
      econAvg: perf?.econAvg ?? null,
      abilityCasts: perf?.abilityCasts ?? null,
      firstBloods: perf?.firstBloods ?? 0,
      hasPerfDetail: perf != null,
      tier: typeof s.tier === "number" ? s.tier : null,
      tierIconUrl: null,
      map: m.meta.map?.name ?? "?",
      agentName: s.character?.name ?? "?",
      agentUuid: s.character?.id ?? null,
      agentImageUrl: null,
      won,
      roundScore: `${teamScore}-${oppScore}`,
      rounds: playerRounds,
      kills: s.kills,
      deaths: s.deaths,
      assists: s.assists,
      acs: rounds ? s.score / rounds : 0,
      adr: rounds ? s.damage.made / rounds : 0,
      hsPct: shots ? (s.shots.head / shots) * 100 : 0,
      bodyPct: shots ? (s.shots.body / shots) * 100 : 0,
      damageMade: s.damage.made,
      damageReceived: s.damage.received,
    });
  }
  return out;
}

/** Rounds/outcome-weighted average of a metric over a game slice; null when empty. */
export function sliceAverage(games: RecentGame[], metric: RecentMetric): number | null {
  if (!games.length) return null;
  if (metric === "kd") {
    const d = games.reduce((a, g) => a + g.deaths, 0);
    const k = games.reduce((a, g) => a + g.kills, 0);
    return d ? k / d : k;
  }
  if (metric === "acs") {
    const r = games.reduce((a, g) => a + g.rounds, 0);
    return r ? games.reduce((a, g) => a + g.acs * g.rounds, 0) / r : 0;
  }
  const r = games.reduce((a, g) => a + g.rounds, 0);
  return r ? games.reduce((a, g) => a + g.adr * g.rounds, 0) / r : 0;
}

/** First half = 5 most recent games, second half = the next 5. */
export function halfAverages(games: RecentGame[], metric: RecentMetric) {
  return {
    recent: sliceAverage(games.slice(0, 5), metric),
    previous: sliceAverage(games.slice(5, 10), metric),
  };
}
