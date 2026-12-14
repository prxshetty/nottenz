export type WindowKey = "act" | "20" | "50";

export interface RiotId {
  name: string;
  tag: string;
  /** Canonical "Name#TAG" form. */
  label: string;
}

export interface RankInfo {
  tierName: string;
  tierId: number;
  rr: number;
  elo: number;
}

export interface PlayerWindowStats {
  riotId: RiotId;
  region: string;
  accountLevel: number;
  rank: RankInfo | null;
  windowLabel: string;
  matches: number;
  wins: number;
  winPct: number;
  rounds: number;
  kd: number;
  kda: number;
  acs: number;
  adr: number;
  hsPct: number;
  killsPerMatch: number;
  topAgent: string | null;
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
}

export interface Comparison {
  a: ScoredPlayer;
  b: ScoredPlayer;
  winner: "a" | "b" | "draw";
  roast: string[];
}
