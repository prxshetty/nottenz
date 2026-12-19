import { cache } from "react";
import { getAgentImages, resolveAgentImage } from "./agents";
import { summarizeByAgent } from "./agentCompare";
import { aggregateMatches, InsufficientMatchesError } from "./aggregate";
import { getAccount, getMmrHistory, getRank, getStoredMatches, HenrikError } from "./henrik";
import { getRankIcons } from "./ranks";
import { scorePlayer } from "./score";
import type { Comparison, PlayerWindowStats, RiotId } from "./types";

export { HenrikError, InsufficientMatchesError };

async function loadPlayer(id: RiotId, act: string, fresh: boolean): Promise<PlayerWindowStats> {
  try {
    const account = await getAccount(id, fresh);
    const [rank, storedAll, mmrHistory] = await Promise.all([
      getRank(account.region, id, fresh),
      getStoredMatches(account.region, id, undefined, fresh),
      getMmrHistory(account.region, id, fresh),
    ]);
    const competitive = storedAll.filter((m) => (m.meta.mode ?? "").toLowerCase() === "competitive");
    const stats = aggregateMatches(id, account.region, account.accountLevel, rank, competitive, act, {
      cardUrl: account.cardWideUrl,
      cardSmallUrl: account.cardSmallUrl,
      rrMap: new Map(mmrHistory.map((e) => [e.matchId, { rrChange: e.rrChange, rrAfter: e.rrAfter }])),
      recentPool: storedAll,
    });
    return { ...stats, agentSummaries: summarizeByAgent(storedAll) };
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
  async (ids: RiotId[], act: string, fresh = false): Promise<Comparison> => {
    const [loaded, agentImages] = await Promise.all([
      Promise.all(ids.map((id) => loadPlayer(id, act, fresh))),
      getAgentImages(),
    ]);
    const rankIcons = getRankIcons();
    for (const p of loaded) {
      for (const a of p.agents) {
        const img = resolveAgentImage(agentImages, a.uuid, a.name);
        a.imageUrl = img?.icon ?? img?.portrait ?? null;
      }
      for (const g of p.recentGames) {
        const img = resolveAgentImage(agentImages, g.agentUuid, g.agentName);
        g.agentImageUrl = img?.icon ?? img?.portrait ?? null;
        g.tierIconUrl = g.tier != null ? (rankIcons.get(g.tier)?.small ?? null) : null;
      }
      for (const a of p.agentSummaries) {
        const img = resolveAgentImage(agentImages, a.uuid, a.name);
        a.imageUrl = img?.icon ?? img?.portrait ?? null;
      }
      if (p.rank) {
        p.rank.iconUrl = rankIcons.get(p.rank.tierId)?.small ?? null;
        p.rank.peakIconUrl =
          p.rank.peakTierId != null ? (rankIcons.get(p.rank.peakTierId)?.small ?? null) : null;
        for (const se of p.rank.seasonal ?? []) {
          se.iconUrl = se.endTierId != null ? (rankIcons.get(se.endTierId)?.small ?? null) : null;
          se.color = se.endTierId != null ? (rankIcons.get(se.endTierId)?.color ?? null) : null;
        }
      }
      for (const g of p.recentGames) {
        if (!g.scoreboard) continue;
        for (const team of g.scoreboard.teams) {
          team.avgTierName =
            team.avgTierId != null ? (rankIcons.get(team.avgTierId)?.name ?? null) : null;
          team.avgTierIconUrl =
            team.avgTierId != null ? (rankIcons.get(team.avgTierId)?.small ?? null) : null;
          for (const sp of team.players) {
            const img = resolveAgentImage(agentImages, sp.agentUuid, sp.agentName);
            sp.agentImageUrl = img?.icon ?? img?.portrait ?? null;
            sp.tierIconUrl = sp.tier != null ? (rankIcons.get(sp.tier)?.small ?? null) : null;
          }
        }
      }
    }
    const players = loaded.map(scorePlayer).sort((a, b) => b.score - a.score);
    return { players };
  },
);
