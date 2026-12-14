import type { Confidence, PlayerWindowStats, ScoreComponent, ScoredPlayer } from "./types";

/** Linear map of value between [lo, hi] anchors onto 0-100, clamped. */
function anchor(value: number, lo: number, hi: number): number {
  if (!Number.isFinite(value)) return 0;
  const t = (value - lo) / (hi - lo);
  return Math.round(Math.min(100, Math.max(0, t * 100)));
}

export function confidenceFor(matches: number): Confidence {
  if (matches < 30) return "LOW";
  if (matches < 80) return "MEDIUM";
  return "HIGH";
}

interface MetricDef {
  key: string;
  label: string;
  weight: number;
  get: (p: PlayerWindowStats) => number;
  lo: number;
  hi: number;
  baseline: number;
}

// Anchors are rough "Silver-to-Radiant lobby" ranges. Each rate metric is
// shrunk toward its baseline by sample size (k=20 pseudo-matches), so a
// 63-match player is pulled ~24% to average while a 154-match player moves
// only ~11% — small samples stop swinging the score on noise.
const SHRINKAGE_K = 20;

const METRICS: MetricDef[] = [
  { key: "acs", label: "ACS", weight: 25, get: (p) => p.acs, lo: 150, hi: 300, baseline: 210 },
  { key: "kd", label: "K/D", weight: 20, get: (p) => p.kd, lo: 0.7, hi: 1.4, baseline: 1.0 },
  { key: "kda", label: "KDA", weight: 15, get: (p) => p.kda, lo: 0.9, hi: 1.9, baseline: 1.3 },
  { key: "adr", label: "ADR", weight: 15, get: (p) => p.adr, lo: 100, hi: 180, baseline: 135 },
  { key: "winpct", label: "Win %", weight: 15, get: (p) => p.winPct, lo: 35, hi: 65, baseline: 50 },
  { key: "hspct", label: "Headshot %", weight: 10, get: (p) => p.hsPct, lo: 15, hi: 40, baseline: 28 },
];

export function scorePlayer(p: PlayerWindowStats): ScoredPlayer {
  const n = Math.max(0, p.matches);
  const shrink = (raw: number, baseline: number) =>
    (n * raw + SHRINKAGE_K * baseline) / (n + SHRINKAGE_K);
  const breakdown: ScoreComponent[] = METRICS.map((m) => ({
    key: m.key,
    label: m.label,
    value: anchor(shrink(m.get(p), m.baseline), m.lo, m.hi),
    weight: m.weight,
  }));
  const totalWeight = breakdown.reduce((sum, c) => sum + c.weight, 0);
  const score = Math.round(
    breakdown.reduce((sum, c) => sum + (c.value * c.weight) / totalWeight, 0),
  );
  return { stats: p, score, breakdown, confidence: confidenceFor(n) };
}
