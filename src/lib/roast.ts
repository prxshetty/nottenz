import type { ScoredPlayer } from "./types";

function fmt(n: number, digits = 0): string {
  return n.toFixed(digits);
}

/**
 * Deterministic template roast from the stat deltas.
 * `players` may be in any order — this sorts a copy by score.
 * Swap for an LLM later behind this signature.
 */
export function generateRoast(players: ScoredPlayer[]): string[] {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const [first, second, last] = [sorted[0], sorted[1], sorted[sorted.length - 1]];
  if (!first) return [];

  const names = sorted.map((p) => p.stats.riotId.label);
  if (names.every((n) => n === names[0])) {
    return [
      "You compared yourself against yourself. Somewhere, a mirror just filed a restraining order.",
      "Identical stats. Identical everything. The only fraud here is you, twice.",
    ];
  }

  const lines: string[] = [];
  const wn = first.stats.riotId.name;

  if (!second || first.score === second.score) {
    lines.push("Dead even at the top. Statistically indistinguishable. The real loser is whoever has to play with all of you.");
  } else {
    const diff = first.score - second.score;
    const sn = second.stats.riotId.name;
    if (diff >= 25) {
      lines.push(`${wn}, this wasn't a comparison. It was a public execution.`);
    } else if (diff >= 12) {
      lines.push(`${wn} clears ${sn}, and it isn't particularly close.`);
    } else if (sorted.length > 2) {
      lines.push(`${wn} tops the table. ${sn} is within striking distance — barely.`);
    } else {
      lines.push(`${wn} edges ${sn}. Barely. Nobody's getting a contract off this.`);
    }
  }

  if (sorted.length >= 3 && last !== first && last !== second) {
    lines.push(
      `${last.stats.riotId.name} finished dead last. The scoreboard has a basement and somebody had to furnish it.`,
    );
  }

  // Biggest gaps between the top two on headline metrics.
  if (second && first.score !== second.score) {
    const a = first.stats;
    const b = second.stats;
    const callouts: { gap: number; text: string }[] = [];
    const stat = (label: string, va: number, vb: number, scale: number, fmtFn: (n: number) => string) => {
      const gap = Math.abs(va - vb) * scale;
      const [hi, lo, hv, lv] = va >= vb ? [first, second, va, vb] : [second, first, vb, va];
      callouts.push({
        gap,
        text: `${label} diff: ${fmtFn(hv)} vs ${fmtFn(lv)} — ${hi.stats.riotId.name} is farming ${lo.stats.riotId.name}.`,
      });
    };
    stat("ACS", a.acs, b.acs, 1, (n) => fmt(n));
    stat("ADR", a.adr, b.adr, 1, (n) => fmt(n));
    stat("K/D", a.kd, b.kd, 100, (n) => fmt(n, 2));
    stat("Win %", a.winPct, b.winPct, 1, (n) => `${fmt(n)}%`);
    stat("Headshot %", a.hsPct, b.hsPct, 1, (n) => `${fmt(n)}%`);
    callouts.sort((x, y) => y.gap - x.gap);
    for (const c of callouts.slice(0, 2)) lines.push(c.text);
  }

  // Highest rank ≠ winner callout.
  const ranked = sorted.filter((p) => p.stats.rank);
  if (ranked.length > 1) {
    const highest = ranked.reduce((best, p) =>
      (p.stats.rank!.tierId > best.stats.rank!.tierId ? p : best),
    );
    if (highest !== first && highest.stats.rank!.tierId > (first.stats.rank?.tierId ?? -1)) {
      lines.push(
        `Rank check: ${highest.stats.riotId.name} is ${highest.stats.rank!.tierName}, ${wn} is ${first.stats.rank?.tierName ?? "lower"}. Higher rank, lower score. One of these is a hardstuck merchant and it isn't the winner.`,
      );
    }
  }

  // Peak-rank receipt (winner only, keeps the roast short).
  const peak = first.stats.rank;
  if (peak?.peakTierName) {
    lines.push(
      `Peak check: ${wn} peaked ${peak.peakTierName}${peak.peakSeasonShort ? ` (${peak.peakSeasonShort})` : ""}. Receipts are forever.`,
    );
  }

  // Hot-streak callout.
  const streak = first.stats.streak;
  if (streak?.type === "W" && streak.count >= 5) {
    lines.push(`${wn} is on a ${streak.count}-game win streak. Disgusting form, unfortunately real.`);
  }

  const counts = sorted.map((p) => p.stats.matches);
  const allSame = counts.every((c) => c === counts[0]);
  lines.push(
    allSame
      ? `Sample size: ${counts[0]} stored matches (${first.stats.windowLabel}). Verdict is final. Appeals will be ignored.`
      : `Sample sizes: ${counts.join(" / ")} stored matches. Verdict is final. Appeals will be ignored.`,
  );
  return lines;
}

export function verdictHeadline(winnerName: string | null, diff: number, playerCount = 2): string {
  if (!winnerName) return "NOBODY WON. SOMEHOW EVERYONE LOST.";
  if (diff >= 25) return `${winnerName.toUpperCase()} ABSOLUTELY COOKED`;
  if (diff >= 12) return playerCount > 2 ? `${winnerName.toUpperCase()} TAKES THE CROWN` : `${winnerName.toUpperCase()} TAKES IT`;
  return playerCount > 2 ? `${winnerName.toUpperCase()} WINS BY A HAIR` : `${winnerName.toUpperCase()} BY A HAIR`;
}
