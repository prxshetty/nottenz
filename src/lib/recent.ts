import type { StoredMatch } from "./henrik";
import type { MatchScoreboard, MatchTags, RecentGame, RoundLine } from "./types";
import { EMPTY_MATCH_TAGS } from "./types";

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
  tags: MatchTags;
  rounds: RoundLine[];
}

/**
 * Derive highlight tags from one v4 match payload for one player:
 * multi-kill rounds (3K/4K/ACE) and won clutches (last teammate alive).
 * Defensive against missing rounds/kills.
 */
/** Per-round kills for one player + whether their team won the round. */
export function roundSeries(raw: unknown, puuid: string): RoundLine[] {
  const m = raw as any;
  const rounds: any[] = Array.isArray(m?.rounds) ? m.rounds : [];
  const kills: any[] = Array.isArray(m?.kills) ? m.kills : [];
  const myTeam = (Array.isArray(m?.players) ? m.players : []).find((p: any) => p?.puuid === puuid)?.team_id;
  const byRound = new Map<number, number>();
  for (const k of kills) {
    if (k?.killer?.puuid === puuid && typeof k?.round === "number") {
      byRound.set(k.round, (byRound.get(k.round) ?? 0) + 1);
    }
  }
  return rounds.map((r) => ({
    kills: byRound.get(r?.id) ?? 0,
    won: typeof r?.winning_team === "string" && r.winning_team === myTeam,
  }));
}

export function matchTags(raw: unknown, puuid: string): MatchTags {
  const m = raw as any;
  const out: MatchTags = { triples: 0, quads: 0, aces: 0, clutches: {}, clutchLost1v1: 0 };
  const rounds: any[] = Array.isArray(m?.rounds) ? m.rounds : [];
  const kills: any[] = Array.isArray(m?.kills) ? m.kills : [];
  const teamOf = new Map<string, string>();
  for (const p of Array.isArray(m?.players) ? m.players : []) {
    if (typeof p?.puuid === "string" && typeof p?.team_id === "string") teamOf.set(p.puuid, p.team_id);
  }
  const myTeam = teamOf.get(puuid);
  const killsByRound = new Map<number, any[]>();
  for (const k of kills) {
    if (typeof k?.round !== "number") continue;
    const list = killsByRound.get(k.round) ?? [];
    list.push(k);
    killsByRound.set(k.round, list);
  }
  for (const r of rounds) {
    const rk = (killsByRound.get(r?.id) ?? []).sort(
      (a, b) => (a?.time_in_round_in_ms ?? 0) - (b?.time_in_round_in_ms ?? 0),
    );
    const mine = rk.filter((k) => k?.killer?.puuid === puuid).length;
    if (mine >= 5) out.aces++;
    else if (mine === 4) out.quads++;
    else if (mine === 3) out.triples++;

    if (!myTeam) continue;
    const alive = new Set(teamOf.keys());
    let clutchAgainst: number | null = null;
    let died = false;
    for (const k of rk) {
      const victim = k?.victim?.puuid;
      if (typeof victim === "string") alive.delete(victim);
      if (victim === puuid) {
        died = true;
        break;
      }
      if (clutchAgainst !== null) continue;
      const matesAlive = [...alive].filter((id) => teamOf.get(id) === myTeam).length;
      const enemiesAlive = [...alive].filter((id) => teamOf.get(id) !== myTeam).length;
      if (matesAlive === 1 && enemiesAlive >= 1) clutchAgainst = enemiesAlive;
    }
    if (!died && clutchAgainst !== null && r?.winning_team === myTeam) {
      out.clutches[clutchAgainst] = (out.clutches[clutchAgainst] ?? 0) + 1;
    } else if (!died && clutchAgainst === 1 && typeof r?.winning_team === "string" && r.winning_team !== myTeam) {
      out.clutchLost1v1++;
    }
  }
  return out;
}

export interface MatchDetailData {
  /** Lowercased "Name#TAG" -> this player's performance info. */
  perfByLabel: Record<string, PerfInfo>;
  scoreboard: MatchScoreboard | null;
}

/** Distill one Henrik v4 match payload once for every player in it. */
export function indexMatchDetail(raw: unknown): MatchDetailData {
  // The single-match endpoint wraps the match in Henrik's { status, data }
  // envelope; the bulk endpoint hands us the bare match object.
  const m = (((raw as { data?: unknown })?.data ?? raw) as any);
  const players: any[] = Array.isArray(m?.players) ? m.players : [];
  const perfByLabel: Record<string, PerfInfo> = {};
  for (const p of players) {
    if (typeof p?.puuid !== "string" || typeof p?.name !== "string") continue;
    const tag = typeof p.tag === "string" ? p.tag : "";
    perfByLabel[`${p.name}#${tag}`.toLowerCase()] = perfForPlayer(m, p.puuid);
  }
  const boards = indexScoreboards({ data: [m] });
  return { perfByLabel, scoreboard: [...boards.values()][0] ?? null };
}

function perfForPlayer(m: any, puuid: string): PerfInfo {
  const players = m?.players;
  const me = Array.isArray(players) ? players.find((p: any) => p?.puuid === puuid) : null;
  const perf = me?.performance ?? {};
  const casts = me?.ability_casts ?? {};
  const castTotal = [casts.grenade, casts.ability1, casts.ability2, casts.ultimate].reduce(
    (a: number, v: unknown) => a + (typeof v === "number" ? v : 0),
    0,
  );
  let firstBloods = 0;
  const rounds = m?.rounds;
  if (Array.isArray(rounds)) {
    for (const r of rounds) {
      if (r?.first_blood?.puuid === puuid) firstBloods++;
    }
  }
  return {
    perfScore: typeof perf.score === "number" ? perf.score : null,
    perfGrade: typeof perf.ratings?.grade === "string" ? perf.ratings.grade : null,
    econAvg: typeof me?.economy?.spent?.average === "number" ? me.economy.spent.average : null,
    abilityCasts: castTotal > 0 ? castTotal : null,
    firstBloods,
    tags: matchTags(m, puuid),
    rounds: roundSeries(m, puuid),
  };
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
    if (!players.some((p: any) => p?.puuid === puuid)) continue;
    map.set(matchId, perfForPlayer(m, puuid));
  }
  return map;
}

/**
 * Pure indexer over a Henrik v4 matches payload: match_id -> full 10-player
 * scoreboard (both teams, sorted by combat score). Defensive parsing.
 */
export function indexScoreboards(raw: unknown): Map<string, MatchScoreboard> {
  const map = new Map<string, MatchScoreboard>();
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) return map;
  for (const m of data) {
    if (!m || typeof m !== "object") continue;
    const matchId = (m as any).metadata?.match_id;
    const players = (m as any).players;
    const teams = (m as any).teams;
    if (typeof matchId !== "string" || !Array.isArray(players) || !Array.isArray(teams)) continue;
    const teamById = new Map<string, { won: boolean; rounds: number }>();
    for (const t of teams) {
      if (typeof t?.team_id === "string") {
        teamById.set(t.team_id, {
          won: t.won === true,
          rounds: (t.rounds?.won ?? 0) + (t.rounds?.lost ?? 0),
        });
      }
    }
    const grouped = new Map<string, MatchScoreboard["teams"][number]["players"]>();
    const wonByTeam = new Map<string, boolean>();
    for (const p of players) {
      const teamId = p?.team_id;
      const st = p?.stats;
      if (typeof teamId !== "string" || !p?.name || !st) continue;
      const rounds = teamById.get(teamId)?.rounds ?? 0;
      const entry = {
        name: String(p.name),
        tag: typeof p.tag === "string" ? p.tag : "",
        agentName: typeof p.agent?.name === "string" ? p.agent.name : "?",
        agentUuid: typeof p.agent?.id === "string" ? p.agent.id : null,
        agentImageUrl: null,
        tier: typeof p.tier?.id === "number" ? p.tier.id : null,
        tierIconUrl: null,
        kills: st.kills ?? 0,
        deaths: st.deaths ?? 0,
        assists: st.assists ?? 0,
        combatScore: st.score ?? 0,
        perfScore: typeof p.performance?.score === "number" ? p.performance.score : null,
        acs: rounds ? (st.score ?? 0) / rounds : 0,
        damageDealt: st.damage?.dealt ?? 0,
      };
      const list = grouped.get(teamId) ?? [];
      list.push(entry);
      grouped.set(teamId, list);
      wonByTeam.set(teamId, teamById.get(teamId)?.won ?? false);
    }
    if (!grouped.size) continue;
    const teamList = [...grouped.entries()].map(([teamId, ps]) => {
      const tiers = ps.map((p) => p.tier).filter((t): t is number => t != null);
      return {
        won: wonByTeam.get(teamId) ?? false,
        avgTierId: tiers.length ? Math.round(tiers.reduce((a, b) => a + b, 0) / tiers.length) : null,
        avgTierName: null as string | null,
        avgTierIconUrl: null as string | null,
        players: ps.sort((a, b) => b.combatScore - a.combatScore),
      };
    });
    // Winning team first, like a match report.
    teamList.sort((a, b) => Number(b.won) - Number(a.won));
    const durationMs =
      typeof (m as any).metadata?.game_length_in_ms === "number" ? (m as any).metadata.game_length_in_ms : null;
    map.set(matchId, { matchId, durationMs, teams: teamList });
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
  boardMap?: Map<string, MatchScoreboard>,
  rrMap?: Map<string, { rrChange: number; rrAfter: number }>,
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
    const rr = (m.meta.id && rrMap?.get(m.meta.id)) || null;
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
      rrChange: rr?.rrChange ?? null,
      rrAfter: rr?.rrAfter ?? null,
      tags: perf?.tags ?? EMPTY_MATCH_TAGS,
      roundLines: perf?.rounds ?? [],
      map: m.meta.map?.name ?? "?",
      agentName: s.character?.name ?? "?",
      agentUuid: s.character?.id ?? null,
      agentImageUrl: null,
      won,
      seasonId: m.meta.season?.id ?? "",
      seasonShort: m.meta.season?.short ?? "",
      scoreboard: (m.meta.id && boardMap?.get(m.meta.id)) || null,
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
