import type { PlayerWindowStats, ScoredPlayer } from "./types";

function fmt(n: number, digits = 0): string {
  return n.toFixed(digits);
}

/** Deterministic template roast from the stat deltas. Swap for an LLM later behind this signature. */
export function generateRoast(a: ScoredPlayer, b: ScoredPlayer): string[] {
  if (a.stats.riotId.label === b.stats.riotId.label) {
    return [
      "You compared yourself against yourself. Somewhere, a mirror just filed a restraining order.",
      "Identical stats. Identical everything. The only fraud here is you, twice.",
    ];
  }

  const [w, l] =
    a.score === b.score
      ? [null, null]
      : a.score > b.score
        ? [a, b]
        : [b, a];
  const lines: string[] = [];

  if (!w || !l) {
    lines.push(
      "Dead even. Statistically indistinguishable. The real loser is whoever has to play with both of you.",
    );
  } else {
    const diff = w.score - l.score;
    const wn = w.stats.riotId.name;
    const ln = l.stats.riotId.name;
    if (diff >= 25) {
      lines.push(`${wn}, this wasn't a comparison. It was a public execution.`);
    } else if (diff >= 12) {
      lines.push(`${wn} clears ${ln}, and it isn't particularly close.`);
    } else {
      lines.push(`${wn} edges it. Barely. Nobody's getting a contract off this.`);
    }
  }

  const callouts: { gap: number; text: string }[] = [];
  const stat = (
    label: string,
    va: number,
    vb: number,
    digits: number,
    scale: number,
    fmtFn: (n: number) => string = (n) => fmt(n, digits),
  ) => {
    const gap = Math.abs(va - vb) * scale;
    const [hi, lo, hv, lv] = va >= vb ? [a, b, va, vb] : [b, a, vb, va];
    callouts.push({
      gap,
      text: `${label} diff: ${fmtFn(hv)} vs ${fmtFn(lv)} — ${hi.stats.riotId.name} is farming ${lo.stats.riotId.name}.`,
    });
  };

  stat("ACS", a.stats.acs, b.stats.acs, 0, 1);
  stat("ADR", a.stats.adr, b.stats.adr, 0, 1);
  stat("K/D", a.stats.kd, b.stats.kd, 2, 100);
  stat("Win %", a.stats.winPct, b.stats.winPct, 0, 1, (n) => `${fmt(n)}%`);
  stat("Headshot %", a.stats.hsPct, b.stats.hsPct, 0, 1, (n) => `${fmt(n)}%`);

  callouts.sort((x, y) => y.gap - x.gap);
  for (const c of callouts.slice(0, 2)) lines.push(c.text);

  if (w && l && w.stats.rank && l.stats.rank && w.stats.rank.tierId !== l.stats.rank.tierId) {
    lines.push(
      `Rank check: ${w.stats.riotId.name} is ${w.stats.rank.tierName}, ${l.stats.riotId.name} is ${l.stats.rank.tierName}. One of these is a hardstuck merchant and it isn't the winner.`,
    );
  }

  const s = a.stats;
  lines.push(
    `Sample size: ${s.matches} stored matches (${s.windowLabel}). Verdict is final. Appeals will be ignored.`,
  );
  return lines;
}

export function verdictHeadline(winnerName: string | null, diff: number): string {
  if (!winnerName) return "NOBODY WON. SOMEHOW BOTH LOST.";
  if (diff >= 25) return `${winnerName.toUpperCase()} ABSOLUTELY COOKED`;
  if (diff >= 12) return `${winnerName.toUpperCase()} TAKES IT`;
  return `${winnerName.toUpperCase()} BY A HAIR`;
}
