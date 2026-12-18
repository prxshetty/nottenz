export interface RiotId {
  name: string;
  tag: string;
  /** Canonical "Name#TAG" form. */
  label: string;
}

export interface SeasonalLine {
  seasonShort: string;
  endTierName: string;
  endTierId?: number;
  iconUrl?: string | null;
  color?: string | null;
  wins: number;
  games: number;
}

export interface ScoreboardPlayer {
  name: string;
  tag: string;
  agentName: string;
  agentUuid: string | null;
  agentImageUrl: string | null;
  tier: number | null;
  tierIconUrl: string | null;
  kills: number;
  deaths: number;
  assists: number;
  combatScore: number;
  /** Riot per-match performance evaluation score (~0-500), when present in v4. */
  perfScore: number | null;
  acs: number;
  damageDealt: number;
}

export interface MatchScoreboard {
  matchId: string;
  durationMs: number | null;
  teams: {
    won: boolean;
    avgTierId: number | null;
    avgTierName: string | null;
    /** Crest for the team's average tier, enriched server-side. */
    avgTierIconUrl?: string | null;
    players: ScoreboardPlayer[];
  }[];
}

export interface RankInfo {
  tierName: string;
  tierId: number;
  rr: number;
  elo: number;
  /** RR change on the most recent competitive update (can be negative). */
  lastChange?: number;
  peakTierName?: string;
  peakTierId?: number;
  peakSeasonShort?: string;
  peakRr?: number;
  leaderboardRank?: number;
  gamesNeededForLeaderboard?: number;
  gamesNeededForRating?: number;
  rankProtectionShields?: number;
  latestMap?: string;
  latestDate?: string;
  /** Total lifetime prestige "act wins" across all acts, when reported. */
  lifetimePrestige?: number;
  /** Per-act end-of-act ranks, newest first as returned by the API. */
  seasonal?: SeasonalLine[];
  /** Small rank crest (valorant-api.com), enriched server-side. */
  iconUrl?: string | null;
  peakIconUrl?: string | null;
}

export interface ModeSplit {
  games: number;
  wins: number;
  winPct: number;
  acs: number;
  kd: number;
  kda: number;
  adr: number;
  hsPct: number;
}

export interface AgentSeasonSplit {
  seasonId: string;
  short: string;
  lastPlayed: string;
  total: ModeSplit;
  competitive: ModeSplit;
  unrated: ModeSplit;
  otherModes: ModeSplit;
  other: ModeSplit;
}

export interface AgentSummary {
  name: string;
  uuid: string | null;
  imageUrl: string | null;
  games: number;
  wins: number;
  winPct: number;
  acs: number;
  kd: number;
  kda: number;
  adr: number;
  hsPct: number;
  competitive: ModeSplit;
  unrated: ModeSplit;
  otherModes: ModeSplit;
  /** Unranked + every other mode combined. */
  other: ModeSplit;
  seasons: AgentSeasonSplit[];
}

export interface MatchTags {
  /** Rounds with exactly 3 kills. */
  triples: number;
  /** Rounds with exactly 4 kills. */
  quads: number;
  /** Rounds with 5+ kills (ACE). */
  aces: number;
  /** Won rounds where the player was last alive, keyed by enemies faced (1-5). */
  clutches: Record<number, number>;
  /** Lost 1v1s where the player was last alive but the round was lost. */
  clutchLost1v1: number;
}

export const EMPTY_MATCH_TAGS: MatchTags = { triples: 0, quads: 0, aces: 0, clutches: {}, clutchLost1v1: 0 };

export interface RoundLine {
  kills: number;
  /** Did the player's team win this round? */
  won: boolean;
}

export interface RecentGame {
  id: string;
  date: string;
  startedAt: string;
  mode: string;
  /** Total combat score. */
  score: number;
  /** Riot performance evaluation score for this match (Henrik v4), when fetched. */
  perfScore: number | null;
  perfGrade: string | null;
  /** Average credits spent per round (v4 economy), when fetched. */
  econAvg: number | null;
  /** Total ability casts (v4), when fetched. */
  abilityCasts: number | null;
  /** Rounds where this player drew first blood (v4), when fetched. */
  firstBloods: number;
  hasPerfDetail: boolean;
  /** Rank tier id at match time + crest URL, when known. */
  tier: number | null;
  tierIconUrl: string | null;
  /** RR gained/lost for this competitive match (Henrik MMR history), when known. */
  rrChange: number | null;
  /** RR in tier after this match, when known. */
  rrAfter: number | null;
  /** Highlight tags derived from round/kill detail (v4), when fetched. */
  tags: MatchTags;
  /** Per-round kills + outcome (v4), when fetched. */
  roundLines: RoundLine[];
  map: string;
  agentName: string;
  agentUuid: string | null;
  agentImageUrl: string | null;
  won: boolean;
  seasonId: string;
  seasonShort: string;
  /** Full 10-player scoreboard (v4), when fetched for this match. */
  scoreboard: MatchScoreboard | null;
  /** Round score from this player's perspective, e.g. "13-7". */
  roundScore: string;
  rounds: number;
  kills: number;
  deaths: number;
  assists: number;
  acs: number;
  adr: number;
  hsPct: number;
  bodyPct: number;
  damageMade: number;
  damageReceived: number;
}

export type Confidence = "LOW" | "MEDIUM" | "HIGH";

export interface AgentLine {
  name: string;
  uuid: string | null;
  /** Bust portrait URL (valorant-api.com), enriched server-side. */
  imageUrl: string | null;
  games: number;
  wins: number;
  winPct: number;
  acs: number;
  kd: number;
  kills: number;
  deaths: number;
  assists: number;
  combatScore: number;
  /** Average Riot performance score over fetched recent games on this agent. */
  avgPerf: number | null;
}

export interface MapLine {
  name: string;
  imageUrl: string | null;
  games: number;
  wins: number;
  winPct: number;
}

export interface BestGame {
  kills: number;
  acs: number;
  map: string;
  date: string;
  won: boolean;
}

export interface PlayerWindowStats {
  riotId: RiotId;
  region: string;
  accountLevel: number;
  rank: RankInfo | null;
  /** Selected act season id for this comparison. */
  actSeasonId: string;
  /** Human label for the selected act (season short). */
  actLabel: string;
  matches: number;
  wins: number;
  losses: number;
  winPct: number;
  rounds: number;
  kd: number;
  kda: number;
  acs: number;
  adr: number;
  hsPct: number;
  bodyPct: number;
  legPct: number;
  damageDiffPerRound: number;
  damageTakenPerRound: number;
  killsTotal: number;
  deathsTotal: number;
  assistsTotal: number;
  killsPerMatch: number;
  deathsPerMatch: number;
  assistsPerMatch: number;
  topAgent: string | null;
  /** Wide player-card art from the account endpoint, when available. */
  cardUrl: string | null;
  cardSmallUrl: string | null;
  /** Most recent match outcomes, newest first (max 10). */
  recentForm: boolean[];
  streak: { type: "W" | "L"; count: number } | null;
  /** Top agents in this window, by games played (max 5). */
  agents: AgentLine[];
  /** Every map played in this window, by games played. */
  maps: MapLine[];
  bestGame: BestGame | null;
  /** Most recent stored competitive games (newest first, max 10), independent of window. */
  recentGames: RecentGame[];
  /** Per-agent performance across ALL stored modes (ranked + unranked/other). */
  agentSummaries: AgentSummary[];
}

export interface ScoreComponent {
  key: string;
  label: string;
  /** 0-100 subscore for this metric. */
  value: number;
  weight: number;
}

export interface ScoredPlayer {
  stats: PlayerWindowStats;
  score: number;
  breakdown: ScoreComponent[];
  confidence: Confidence;
}

export interface Comparison {
  /** Players sorted by score, highest first. */
  players: ScoredPlayer[];
}
