import { cache } from "react";
import { getAgentImages, resolveAgentImage } from "./agents";
import { summarizeByAgent } from "./agentCompare";
import { aggregateMatches, InsufficientMatchesError } from "./aggregate";
import { getAccount, getMmrHistory, getRank, getStoredMatches, getV4Enrichment, HenrikError } from "./henrik";
import { getMapImages, resolveMapImage } from "./maps";
import { getRankIcons } from "./ranks";
import { scorePlayer } from "./score";
import type { Comparison, PlayerWindowStats, RiotId } from "./types";

export { HenrikError, InsufficientMatchesError };

async function loadPlayer(id: RiotId, act: string, includePerf: boolean): Promise<PlayerWindowStats> {
  try {
    const account = await getAccount(id);
    const [rank, storedAll, enrichment, mmrHistory] = await Promise.all([
      getRank(account.region, id),
      getStoredMatches(account.region, id),
      includePerf
        ? getV4Enrichment(account.region, id, account.puuid)
        : Promise.resolve({ perf: new Map(), boards: new Map() }),
      getMmrHistory(account.region, id),
    ]);
    const competitive = storedAll.filter((m) => (m.meta.mode ?? "").toLowerCase() === "competitive");
    const stats = aggregateMatches(id, account.region, account.accountLevel, rank, competitive, act, {
      cardUrl: account.cardWideUrl,
      cardSmallUrl: account.cardSmallUrl,
      perfMap: enrichment.perf,
      boardMap: enrichment.boards,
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
  async (ids: RiotId[], act: string): Promise<Comparison> => {
    // v4 perf detail costs ~10 rate units/player — only fetch it for small comparisons.
    const includePerf = ids.length <= 3;
    const [loaded, agentImages, rankIcons, mapImages] = await Promise.all([
      Promise.all(ids.map((id) => loadPlayer(id, act, includePerf))),
      getAgentImages(),
      getRankIcons(),
      getMapImages(),
    ]);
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
      for (const m of p.maps) {
        const img = resolveMapImage(mapImages, m.name);
        m.imageUrl = img?.splash ?? img?.icon ?? null;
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
      // Average Riot perf per agent from the fetched recent games (v4 detail).
      const perfByAgent = new Map<string, { sum: number; n: number }>();
      for (const g of p.recentGames) {
        if (g.perfScore == null) continue;
        const cur = perfByAgent.get(g.agentName.toLowerCase()) ?? { sum: 0, n: 0 };
        cur.sum += g.perfScore;
        cur.n++;
        perfByAgent.set(g.agentName.toLowerCase(), cur);
      }
      for (const a of p.agents) {
        const agg = perfByAgent.get(a.name.toLowerCase());
        a.avgPerf = agg ? Math.round(agg.sum / agg.n) : null;
      }
    }
    const players = loaded.map(scorePlayer).sort((a, b) => b.score - a.score);
    return { players };
  },
);
