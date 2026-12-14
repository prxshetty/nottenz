import { cache } from "react";
import { getAgentImages, resolveAgentImage } from "./agents";
import { aggregateMatches, InsufficientMatchesError } from "./aggregate";
import { getAccount, getRank, getStoredMatches, HenrikError } from "./henrik";
import { generateRoast } from "./roast";
import { scorePlayer } from "./score";
import type { Comparison, PlayerWindowStats, RiotId, WindowKey } from "./types";

export { HenrikError, InsufficientMatchesError };

async function loadPlayer(id: RiotId, window: WindowKey): Promise<PlayerWindowStats> {
  try {
    const account = await getAccount(id);
    const [rank, stored] = await Promise.all([
      getRank(account.region, id),
      getStoredMatches(account.region, id),
    ]);
    return aggregateMatches(id, account.region, account.accountLevel, rank, stored, window, {
      cardUrl: account.cardWideUrl,
      cardSmallUrl: account.cardSmallUrl,
    });
  } catch (e) {
    if (e instanceof InsufficientMatchesError) {
      throw new InsufficientMatchesError(e.needed, e.have);
    }
    if (e instanceof HenrikError) {
      throw new HenrikError(`${id.label}: ${e.message}`, e.status, e.resetSeconds);
    }
    throw e;
  }
}

/** Server-side only (uses the Henrik API key). Cached per request + Next fetch cache. */
export const comparePlayers = cache(
  async (ids: RiotId[], window: WindowKey): Promise<Comparison> => {
    const [loaded, agentImages] = await Promise.all([
      Promise.all(ids.map((id) => loadPlayer(id, window))),
      getAgentImages(),
    ]);
    for (const p of loaded) {
      for (const a of p.agents) {
        const img = resolveAgentImage(agentImages, a.uuid, a.name);
        a.imageUrl = img?.icon ?? img?.portrait ?? null;
      }
    }
    const players = loaded.map(scorePlayer).sort((a, b) => b.score - a.score);
    return { players, roast: generateRoast(players) };
  },
);
