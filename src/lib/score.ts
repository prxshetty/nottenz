import type { PlayerWindowStats, ScoreComponent, ScoredPlayer } from "./types";

/** Linear map of value between [lo, hi] anchors onto 0-100, clamped. */
function anchor(value: number, lo: number, hi: number): number {
  if (!Number.isFinite(value)) return 0;
  const t = (value - lo) / (hi - lo);
  return Math.round(Math.min(100, Math.max(0, t * 100)));
}

interface MetricDef {
  key: string;
  label: string;
  weight: number;
  get: (p: PlayerWindowStats) => number;
  lo: number;
  hi: number;
}

// Anchors are rough “Silver-to-Radiant lobby” ranges — good enough to order
// two friends consistently; nobody should treat the absolute score as science.
const METRICS: MetricDef[] = [
  { key: "acs", label: "ACS", weight: 25, get: (p) => p.acs, lo: 150, hi: 300 },
  { key: "kd", label: "K/D", weight: 20, get: (p) => p.kd, lo: 0.7, hi: 1.4 },
  { key: "kda", label: "KDA", weight: 15, get: (p) => p.kda, lo: 0.9, hi: 1.9 },
  { key: "adr", label: "ADR", weight: 15, get: (p) => p.adr, lo: 100, hi: 180 },
  { key: "winpct", label: "Win %", weight: 15, get: (p) => p.winPct, lo: 35, hi: 65 },
  { key: "hspct", label: "Headshot %", weight: 10, get: (p) => p.hsPct, lo: 15, hi: 40 },
];

export function scorePlayer(p: PlayerWindowStats): ScoredPlayer {
  const breakdown: ScoreComponent[] = METRICS.map((m) => ({
    key: m.key,
    label: m.label,
    value: anchor(m.get(p), m.lo, m.hi),
    weight: m.weight,
  }));
  const totalWeight = breakdown.reduce((sum, c) => sum + c.weight, 0);
  const score = Math.round(
    breakdown.reduce((sum, c) => sum + (c.value * c.weight) / totalWeight, 0),
  );
  return { stats: p, score, breakdown };
}
