import type { StoredMatch } from "./henrik";
import type { AgentSeasonSplit, AgentSummary, ModeSplit } from "./types";

interface Acc {
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  damageMade: number;
  head: number;
  shots: number;
  rounds: number;
}

function emptyAcc(): Acc {
  return { games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, score: 0, damageMade: 0, head: 0, shots: 0, rounds: 0 };
}

function addMatch(acc: Acc, m: StoredMatch): void {
  const s = m.stats;
  const rounds = m.teams.red + m.teams.blue;
  const won = (s.team === "Blue" && m.teams.blue > m.teams.red) || (s.team === "Red" && m.teams.red > m.teams.blue);
  acc.games++;
  if (won) acc.wins++;
  acc.kills += s.kills;
  acc.deaths += s.deaths;
  acc.assists += s.assists;
  acc.score += s.score;
  acc.damageMade += s.damage.made;
  acc.head += s.shots.head;
  acc.shots += s.shots.head + s.shots.body + s.shots.leg;
  acc.rounds += rounds;
}

function toSplit(acc: Acc): ModeSplit {
  return {
    games: acc.games,
    wins: acc.wins,
    winPct: acc.games ? (acc.wins / acc.games) * 100 : 0,
    acs: acc.rounds ? acc.score / acc.rounds : 0,
    kd: acc.deaths ? acc.kills / acc.deaths : acc.kills,
    kda: acc.deaths ? (acc.kills + acc.assists) / acc.deaths : acc.kills + acc.assists,
    adr: acc.rounds ? acc.damageMade / acc.rounds : 0,
    hsPct: acc.shots ? (acc.head / acc.shots) * 100 : 0,
  };
}

type Bucket = "competitive" | "unrated" | "otherModes";

function bucketOf(mode: string | undefined): Bucket {
  const m = (mode ?? "").toLowerCase();
  if (m === "competitive") return "competitive";
  if (m === "unrated") return "unrated";
  return "otherModes";
}

interface AgentAcc {
  name: string;
  uuid: string | null;
  total: Acc;
  competitive: Acc;
  unrated: Acc;
  otherModes: Acc;
  other: Acc;
  seasons: Map<string, { short: string; lastPlayed: string; total: Acc; competitive: Acc; unrated: Acc; otherModes: Acc; other: Acc }>;
}

/**
 * Per-agent performance across ALL stored modes, with ranked / unrated /
 * other-mode splits and per-act (season) slices for filtering.
 */
export function summarizeByAgent(matches: StoredMatch[]): AgentSummary[] {
  const byAgent = new Map<string, AgentAcc>();
  for (const m of matches) {
    const name = m.stats?.character?.name;
    if (!name || typeof m.stats.kills !== "number") continue;
    const key = name.toLowerCase();
    let entry = byAgent.get(key);
    if (!entry) {
      entry = {
        name,
        uuid: m.stats.character.id ?? null,
        total: emptyAcc(),
        competitive: emptyAcc(),
        unrated: emptyAcc(),
        otherModes: emptyAcc(),
        other: emptyAcc(),
        seasons: new Map(),
      };
      byAgent.set(key, entry);
    }
    const bucket = bucketOf(m.meta.mode);
    addMatch(entry.total, m);
    addMatch(entry[bucket], m);
    if (bucket !== "competitive") addMatch(entry.other, m);

    const seasonId = m.meta.season?.id;
    if (seasonId) {
      let se = entry.seasons.get(seasonId);
      if (!se) {
        se = {
          short: m.meta.season.short ?? "?",
          lastPlayed: "",
          total: emptyAcc(),
          competitive: emptyAcc(),
          unrated: emptyAcc(),
          otherModes: emptyAcc(),
          other: emptyAcc(),
        };
        entry.seasons.set(seasonId, se);
      }
      if (m.meta.started_at > se.lastPlayed) se.lastPlayed = m.meta.started_at;
      addMatch(se.total, m);
      addMatch(se[bucket], m);
      if (bucket !== "competitive") addMatch(se.other, m);
    }
  }

  return [...byAgent.values()]
    .map((e) => {
      const t = toSplit(e.total);
      const seasons: AgentSeasonSplit[] = [...e.seasons.entries()].map(([seasonId, se]) => ({
        seasonId,
        short: se.short,
        lastPlayed: se.lastPlayed.slice(0, 10),
        total: toSplit(se.total),
        competitive: toSplit(se.competitive),
        unrated: toSplit(se.unrated),
        otherModes: toSplit(se.otherModes),
        other: toSplit(se.other),
      }));
      return {
        name: e.name,
        uuid: e.uuid,
        imageUrl: null,
        games: t.games,
        wins: t.wins,
        winPct: t.winPct,
        acs: t.acs,
        kd: t.kd,
        kda: t.kda,
        adr: t.adr,
        hsPct: t.hsPct,
        competitive: toSplit(e.competitive),
        unrated: toSplit(e.unrated),
        otherModes: toSplit(e.otherModes),
        other: toSplit(e.other),
        seasons,
      } satisfies AgentSummary;
    })
    .sort((a, b) => b.games - a.games);
}

function anchor(v: number, lo: number, hi: number): number {
  return Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
}

/** Composite agent-performance index (0-100), lightly shrunk for small samples. */
export function agentPerformanceIndex(s: Pick<AgentSummary, "acs" | "kd" | "winPct" | "games">): number {
  const k = 6; // pseudo-games pulled toward baseline, same idea as main score
  const n = Math.max(0, s.games);
  const shrink = (raw: number, base: number) => (n * raw + k * base) / (n + k);
  return Math.round(
    0.45 * anchor(shrink(s.acs, 215), 150, 300) +
      0.35 * anchor(shrink(s.kd, 1.0), 0.7, 1.4) +
      0.2 * anchor(shrink(s.winPct, 50), 35, 65),
  );
}

export interface AgentVerdict {
  /** Index into the compared pair, or null when neither claim is credible. */
  winner: number | null;
  scores: [number | null, number | null];
}

/** Who's the better {agent}? Null summary = never played it. */
export function compareAgent(a: AgentSummary | null, b: AgentSummary | null): AgentVerdict {
  const scoreA = a ? agentPerformanceIndex(a) : null;
  const scoreB = b ? agentPerformanceIndex(b) : null;
  let winner: number | null = null;
  if (a && b) {
    winner = scoreA === scoreB ? null : scoreA! > scoreB! ? 0 : 1;
  } else if (a && a.games >= 3) winner = 0;
  else if (b && b.games >= 3) winner = 1;
  return { winner, scores: [scoreA, scoreB] };
}
