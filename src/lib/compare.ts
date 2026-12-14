import { cache } from "react";
import { aggregateMatches, InsufficientMatchesError } from "./aggregate";
import { getAccount, getRank, getStoredMatches, HenrikError } from "./henrik";
import { generateRoast } from "./roast";
import { scorePlayer } from "./score";
import type { Comparison, PlayerWindowStats, RiotId, WindowKey } from "./types";

export { HenrikError, InsufficientMatchesError };

async function loadPlayer(id: RiotId, window: WindowKey): Promise<PlayerWindowStats> {
  const account = await getAccount(id);
  const [rank, stored] = await Promise.all([
    getRank(account.region, id),
    getStoredMatches(account.region, id),
  ]);
  return aggregateMatches(id, account.region, account.accountLevel, rank, stored, window);
}

/** Server-side only (uses the Henrik API key). Cached per request + Next fetch cache. */
export const comparePlayers = cache(
  async (a: RiotId, b: RiotId, window: WindowKey): Promise<Comparison> => {
    const [pa, pb] = await Promise.all([loadPlayer(a, window), loadPlayer(b, window)]);
    const sa = scorePlayer(pa);
    const sb = scorePlayer(pb);
    const winner = sa.score === sb.score ? "draw" : sa.score > sb.score ? "a" : "b";
    return { a: sa, b: sb, winner, roast: generateRoast(sa, sb) };
  },
);
