import type { StoredMatch } from "./henrik";
import type { PlayerWindowStats, RiotId, WindowKey } from "./types";
import { windowLabel } from "./parse";

export class InsufficientMatchesError extends Error {
  constructor(public needed: number, public have: number) {
    super(`Only ${have} stored matches available, need at least ${needed}.`);
    this.name = "InsufficientMatchesError";
  }
}

/**
 * Pick the match slice for a window. Stored matches are assumed sorted
 * newest-first (getStoredMatches guarantees this).
 */
export function selectWindow(matches: StoredMatch[], window: WindowKey): { slice: StoredMatch[]; seasonShort?: string } {
  if (matches.length === 0) return { slice: [] };
  if (window === "act") {
    const seasonId = matches[0].meta.season.id;
    const slice = matches.filter((m) => m.meta.season.id === seasonId);
    return { slice, seasonShort: matches[0].meta.season.short };
  }
  const n = window === "20" ? 20 : 50;
  return { slice: matches.slice(0, n) };
}

export function aggregateMatches(
  riotId: RiotId,
  region: string,
  accountLevel: number,
  rank: PlayerWindowStats["rank"],
  matches: StoredMatch[],
  window: WindowKey,
): PlayerWindowStats {
  const { slice, seasonShort } = selectWindow(matches, window);
  const minNeeded = window === "act" ? 5 : 5;
  if (slice.length < minNeeded) {
    throw new InsufficientMatchesError(minNeeded, slice.length);
  }

  let wins = 0, kills = 0, deaths = 0, assists = 0, score = 0, damage = 0;
  let head = 0, body = 0, leg = 0, rounds = 0;
  const agents = new Map<string, number>();

  for (const m of slice) {
    const s = m.stats;
    const won = (s.team === "Blue" && m.teams.blue > m.teams.red) || (s.team === "Red" && m.teams.red > m.teams.blue);
    if (won) wins++;
    kills += s.kills;
    deaths += s.deaths;
    assists += s.assists;
    score += s.score;
    damage += s.damage.made;
    head += s.shots.head;
    body += s.shots.body;
    leg += s.shots.leg;
    rounds += m.teams.red + m.teams.blue;
    const agent = s.character?.name;
    if (agent) agents.set(agent, (agents.get(agent) ?? 0) + 1);
  }

  const shots = head + body + leg;
  const topAgent = [...agents.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    riotId,
    region,
    accountLevel,
    rank,
    windowLabel: windowLabel(window, seasonShort),
    matches: slice.length,
    wins,
    winPct: (wins / slice.length) * 100,
    rounds,
    kd: deaths ? kills / deaths : kills,
    kda: deaths ? (kills + assists) / deaths : kills + assists,
    acs: rounds ? score / rounds : 0,
    adr: rounds ? damage / rounds : 0,
    hsPct: shots ? (head / shots) * 100 : 0,
    killsPerMatch: kills / slice.length,
    topAgent,
  };
}
