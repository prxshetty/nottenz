import type { StoredMatch } from "./henrik";
import type {
  AgentLine,
  BestGame,
  MapLine,
  PlayerWindowStats,
  RiotId,
} from "./types";
import { summarizeRecentGames } from "./recent";

export class InsufficientMatchesError extends Error {
  constructor(public needed: number, public have: number) {
    super(`Only ${have} stored matches available, need at least ${needed}.`);
    this.name = "InsufficientMatchesError";
  }
}

/**
 * Pick the match slice for an act. Stored matches are assumed sorted
 * newest-first (getStoredMatches guarantees this). "latest" selects the
 * season of the most recent match.
 */
export function selectAct(
  matches: StoredMatch[],
  act: string,
): { slice: StoredMatch[]; seasonId: string; seasonShort: string } {
  if (matches.length === 0) return { slice: [], seasonId: "", seasonShort: "" };
  const seasonId = !act || act === "latest" ? matches[0].meta.season.id : act;
  const slice = matches.filter((m) => m.meta.season.id === seasonId);
  const seasonShort =
    slice[0]?.meta.season.short ??
    matches.find((m) => m.meta.season.id === seasonId)?.meta.season.short ??
    seasonId;
  return { slice, seasonId, seasonShort };
}

export interface AggregateExtras {
  cardUrl?: string | null;
  cardSmallUrl?: string | null;
  perfMap?: Map<string, import("./recent").PerfInfo>;
  boardMap?: Map<string, import("./types").MatchScoreboard>;
  /** Per-match RR changes (match id -> delta + RR after), from MMR history. */
  rrMap?: Map<string, { rrChange: number; rrAfter: number }>;
  /** Recent-games pool override (all modes); defaults to the aggregate input. */
  recentPool?: import("./henrik").StoredMatch[];
}

function wonMatch(m: StoredMatch): boolean {
  const s = m.stats;
  return (s.team === "Blue" && m.teams.blue > m.teams.red) || (s.team === "Red" && m.teams.red > m.teams.blue);
}

export function aggregateMatches(
  riotId: RiotId,
  region: string,
  accountLevel: number,
  rank: PlayerWindowStats["rank"],
  matches: StoredMatch[],
  act: string,
  extras: AggregateExtras = {},
): PlayerWindowStats {
  const { slice, seasonId, seasonShort } = selectAct(matches, act);
  const minNeeded = 5;
  if (slice.length < minNeeded) {
    throw new InsufficientMatchesError(minNeeded, slice.length);
  }

  let wins = 0, kills = 0, deaths = 0, assists = 0, score = 0, damageMade = 0, damageReceived = 0;
  let head = 0, body = 0, leg = 0, rounds = 0;
  const agentMap = new Map<string, { uuid: string | null; games: number; wins: number; kills: number; deaths: number; assists: number; score: number; rounds: number }>();
  const mapMap = new Map<string, { games: number; wins: number }>();
  let bestByKills: BestGame | null = null;
  let bestByAcs: BestGame | null = null;

  const recentForm: boolean[] = [];
  for (const m of slice) {
    const s = m.stats;
    const won = wonMatch(m);
    const matchRounds = m.teams.red + m.teams.blue;
    if (won) wins++;
    if (recentForm.length < 10) recentForm.push(won);
    kills += s.kills;
    deaths += s.deaths;
    assists += s.assists;
    score += s.score;
    damageMade += s.damage.made;
    damageReceived += s.damage.received;
    head += s.shots.head;
    body += s.shots.body;
    leg += s.shots.leg;
    rounds += matchRounds;

    const agentName = s.character?.name;
    if (agentName) {
      const a = agentMap.get(agentName) ?? { uuid: s.character.id ?? null, games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, score: 0, rounds: 0 };
      a.games++;
      if (won) a.wins++;
      a.kills += s.kills;
      a.deaths += s.deaths;
      a.assists += s.assists;
      a.score += s.score;
      a.rounds += matchRounds;
      agentMap.set(agentName, a);
    }
    const mapName = m.meta.map?.name;
    if (mapName) {
      const mp = mapMap.get(mapName) ?? { games: 0, wins: 0 };
      mp.games++;
      if (won) mp.wins++;
      mapMap.set(mapName, mp);
    }

    const candidate: BestGame = {
      kills: s.kills,
      acs: matchRounds ? s.score / matchRounds : 0,
      map: mapName ?? "?",
      date: m.meta.started_at.slice(0, 10),
      won,
    };
    if (!bestByKills || candidate.kills > bestByKills.kills) bestByKills = candidate;
    if (!bestByAcs || candidate.acs > bestByAcs.acs) bestByAcs = candidate;
  }

  let streak: PlayerWindowStats["streak"] = null;
  if (slice.length > 0) {
    const firstWon = wonMatch(slice[0]);
    let count = 0;
    for (const m of slice) {
      if (wonMatch(m) === firstWon) count++;
      else break;
    }
    streak = { type: firstWon ? "W" : "L", count };
  }

  const agents: AgentLine[] = [...agentMap.entries()]
    .map(([name, a]) => ({
      name,
      uuid: a.uuid,
      imageUrl: null,
      games: a.games,
      wins: a.wins,
      winPct: a.games ? (a.wins / a.games) * 100 : 0,
      acs: a.rounds ? a.score / a.rounds : 0,
      kd: a.deaths ? a.kills / a.deaths : a.kills,
      kills: a.kills,
      deaths: a.deaths,
      assists: a.assists,
      combatScore: a.score,
      avgPerf: null,
    }))
    .sort((x, y) => y.games - x.games)
    .slice(0, 5);

  const maps: MapLine[] = [...mapMap.entries()]
    .map(([name, mp]) => ({
      name,
      imageUrl: null,
      games: mp.games,
      wins: mp.wins,
      winPct: mp.games ? (mp.wins / mp.games) * 100 : 0,
    }))
    // Best maps first: win% desc (maps with 3+ games ahead of tiny samples), then volume.
    .sort((x, y) => {
      const xBig = x.games >= 3 ? 1 : 0;
      const yBig = y.games >= 3 ? 1 : 0;
      if (xBig !== yBig) return yBig - xBig;
      if (y.winPct !== x.winPct) return y.winPct - x.winPct;
      return y.games - x.games;
    });

  const shots = head + body + leg;
  const bestGame = bestByKills && bestByAcs
    ? (bestByAcs.acs >= bestByKills.acs ? { ...bestByAcs } : { ...bestByKills })
    : bestByKills ?? bestByAcs;

  return {
    riotId,
    region,
    accountLevel,
    rank,
    actSeasonId: seasonId,
    actLabel: seasonShort,
    matches: slice.length,
    wins,
    losses: slice.length - wins,
    winPct: (wins / slice.length) * 100,
    rounds,
    kd: deaths ? kills / deaths : kills,
    kda: deaths ? (kills + assists) / deaths : kills + assists,
    acs: rounds ? score / rounds : 0,
    adr: rounds ? damageMade / rounds : 0,
    hsPct: shots ? (head / shots) * 100 : 0,
    bodyPct: shots ? (body / shots) * 100 : 0,
    legPct: shots ? (leg / shots) * 100 : 0,
    damageDiffPerRound: rounds ? (damageMade - damageReceived) / rounds : 0,
    damageTakenPerRound: rounds ? damageReceived / rounds : 0,
    killsTotal: kills,
    deathsTotal: deaths,
    assistsTotal: assists,
    killsPerMatch: kills / slice.length,
    deathsPerMatch: deaths / slice.length,
    assistsPerMatch: assists / slice.length,
    topAgent: agents[0]?.name ?? null,
    cardUrl: extras.cardUrl ?? null,
    cardSmallUrl: extras.cardSmallUrl ?? null,
    recentForm,
    streak,
    agents,
    maps,
    bestGame,
    recentGames: summarizeRecentGames(extras.recentPool ?? matches, 30, extras.perfMap, extras.boardMap, extras.rrMap),
    agentSummaries: [],
  };
}
