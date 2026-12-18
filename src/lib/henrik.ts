import type { RankInfo, RiotId } from "./types";
import type { MatchScoreboard } from "./types";
import { indexPerformance, indexScoreboards, type PerfInfo } from "./recent";

const BASE = "https://api.henrikdev.xyz";

export class HenrikError extends Error {
  status: number;
  resetSeconds: number | null;
  constructor(message: string, status: number, resetSeconds: number | null = null) {
    super(message);
    this.name = "HenrikError";
    this.status = status;
    this.resetSeconds = resetSeconds;
  }
}

async function henrikFetch(path: string, revalidate: number): Promise<unknown> {
  const key = process.env.HENRIK_API_KEY;
  if (!key) {
    throw new HenrikError("HENRIK_API_KEY is not configured on the server.", 500);
  }
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      headers: { Authorization: key },
      next: { revalidate },
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new HenrikError("Could not reach the stats API. Try again in a moment.", 502);
  }
  if (res.status === 404) {
    throw new HenrikError("Player not found. Check the name and tag.", 404);
  }
  if (res.status === 429) {
    const reset = Number(res.headers.get("x-ratelimit-reset") ?? "60");
    throw new HenrikError("Stats API rate limit hit. Try again in a minute.", 429, Number.isFinite(reset) ? reset : 60);
  }
  if (!res.ok) {
    throw new HenrikError(`Stats API error (HTTP ${res.status}). Try again in a moment.`, res.status);
  }
  return res.json();
}

export interface AccountInfo {
  puuid: string;
  region: string;
  accountLevel: number;
  cardWideUrl: string | null;
  cardSmallUrl: string | null;
}

export async function getAccount(id: RiotId): Promise<AccountInfo> {
  const data = await henrikFetch(
    `/valorant/v1/account/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}`,
    3600,
  );
  const d = (data as { data?: Record<string, any> })?.data;
  if (!d || typeof d.region !== "string" || typeof d.puuid !== "string") {
    throw new HenrikError("Unexpected account response from stats API.", 502);
  }
  return {
    puuid: d.puuid,
    region: d.region,
    accountLevel: typeof d.account_level === "number" ? d.account_level : 0,
    cardWideUrl: typeof d.card?.wide === "string" ? d.card.wide : null,
    cardSmallUrl: typeof d.card?.small === "string" ? d.card.small : null,
  };
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Pure normalizer for the MMR v3 payload (exported for tests). */
export function normalizeRankV3(raw: unknown): RankInfo | null {
  const d = (raw as { data?: Record<string, any> })?.data;
  const cur = d?.current;
  if (!d || !cur?.tier) return null;
  const peak = d.peak ?? null;
  let lifetimePrestige: number | undefined;
  if (d.lifetime_prestige && typeof d.lifetime_prestige === "object") {
    const vals = Object.values(d.lifetime_prestige as Record<string, any>)
      .map((v) => num(v?.count))
      .filter((n): n is number => n !== undefined);
    if (vals.length) lifetimePrestige = vals.reduce((a, b) => a + b, 0);
  }
  const seasonal = Array.isArray(d.seasonal)
    ? d.seasonal
        .map((s: any) => ({
          seasonShort: str(s?.season?.short) ?? "?",
          endTierName: str(s?.end_tier?.name) ?? "Unknown",
          endTierId: num(s?.end_tier?.id),
          wins: num(s?.wins) ?? 0,
          games: num(s?.games) ?? 0,
        }))
        .slice(0, 6)
    : undefined;
  return {
    tierName: str(cur.tier.name) ?? "Unrated",
    tierId: num(cur.tier.id) ?? 0,
    rr: num(cur.rr) ?? 0,
    elo: num(cur.elo) ?? 0,
    lastChange: num(cur.last_change) ?? num(d.latest_update?.last_change),
    peakTierName: peak ? str(peak.tier?.name) : undefined,
    peakTierId: peak ? num(peak.tier?.id) : undefined,
    peakSeasonShort: peak ? str(peak.season?.short) : undefined,
    peakRr: peak ? num(peak.rr) : undefined,
    leaderboardRank: num(cur.leaderboard_placement?.rank),
    gamesNeededForLeaderboard: num(cur.games_needed_for_leaderboard),
    gamesNeededForRating: num(cur.games_needed_for_rating),
    rankProtectionShields: num(cur.rank_protection_shields),
    latestMap: str(d.latest_update?.map?.name),
    latestDate: str(d.latest_update?.date),
    lifetimePrestige,
    seasonal: seasonal?.length ? seasonal : undefined,
  };
}

/** Pure normalizer for the legacy MMR v1 payload (exported for tests). */
export function normalizeRankV1(raw: unknown): RankInfo | null {
  const d = (raw as { data?: Record<string, any> })?.data;
  if (!d) return null;
  return {
    tierName: str(d.currenttierpatched) ?? "Unrated",
    tierId: num(d.currenttier) ?? 0,
    rr: num(d.ranking_in_tier) ?? 0,
    elo: num(d.elo) ?? 0,
    lastChange: num(d.mmr_change_to_last_game),
  };
}

export async function getRank(region: string, id: RiotId): Promise<RankInfo | null> {
  const r = encodeURIComponent(region);
  const n = encodeURIComponent(id.name);
  const t = encodeURIComponent(id.tag);
  try {
    const v3 = await henrikFetch(`/valorant/v3/mmr/${r}/pc/${n}/${t}`, 300);
    const rank = normalizeRankV3(v3);
    if (rank) return rank;
  } catch {
    // fall through to v1
  }
  try {
    const v1 = await henrikFetch(`/valorant/v1/mmr/${r}/${n}/${t}`, 300);
    return normalizeRankV1(v1);
  } catch {
    return null; // rank is decorative — never fail a comparison over it
  }
}

/** Minimal shape of a Henrik stored match (v1/stored-matches). */
export interface StoredMatch {
  meta: {
    id: string;
    started_at: string;
    season: { id: string; short: string };
    map: { name: string };
    mode?: string;
  };
  stats: {
    character: { id?: string; name: string };
    score: number;
    kills: number;
    deaths: number;
    assists: number;
    shots: { head: number; body: number; leg: number };
    damage: { made: number; received: number };
    team: string;
    tier?: number;
  };
  teams: { red: number; blue: number };
}

export async function getStoredMatches(region: string, id: RiotId, mode?: string): Promise<StoredMatch[]> {
  const qs = mode ? `?mode=${encodeURIComponent(mode)}` : "";
  const data = await henrikFetch(
    `/valorant/v1/stored-matches/${encodeURIComponent(region)}/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}${qs}`,
    600,
  );
  const arr = (data as { data?: unknown })?.data;
  if (!Array.isArray(arr)) {
    throw new HenrikError("Unexpected match history response from stats API.", 502);
  }
  return arr.filter(isStoredMatch).sort((a, b) => b.meta.started_at.localeCompare(a.meta.started_at));
}

export interface MmrHistoryEntry {
  matchId: string;
  /** RR delta for the match (can be negative). */
  rrChange: number;
  /** RR in tier after the match. */
  rrAfter: number;
}

/**
 * Per-match RR changes for the player's latest competitive games
 * (v1/mmr-history, last ~20). Best-effort: failures yield an empty list so
 * the comparison never breaks over it.
 */
export async function getMmrHistory(region: string, id: RiotId): Promise<MmrHistoryEntry[]> {
  try {
    const data = await henrikFetch(
      `/valorant/v1/mmr-history/${encodeURIComponent(region)}/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}`,
      300,
    );
    const arr = (data as { data?: unknown })?.data;
    if (!Array.isArray(arr)) return [];
    const out: MmrHistoryEntry[] = [];
    for (const e of arr) {
      const cur = e as Record<string, any>;
      if (typeof cur?.match_id !== "string") continue;
      const change = num(cur.mmr_change_to_last_game);
      const after = num(cur.ranking_in_tier);
      if (change === undefined && after === undefined) continue;
      out.push({ matchId: cur.match_id, rrChange: change ?? 0, rrAfter: after ?? 0 });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Per-match performance evaluation (Riot, via Henrik v4) for the player's
 * latest competitive matches. Best-effort: any failure yields an empty map
 * and the UI falls back to combat score. Costs ~10 rate units per call, so
 * callers gate it (small player counts) and Next caches it for 10 minutes.
 */
export interface V4Enrichment {
  perf: Map<string, PerfInfo>;
  boards: Map<string, MatchScoreboard>;
}

const EMPTY_ENRICHMENT: V4Enrichment = { perf: new Map(), boards: new Map() };
const perfCache = new Map<string, { data: V4Enrichment; expires: number }>();

export async function getV4Enrichment(
  region: string,
  id: RiotId,
  puuid: string,
): Promise<V4Enrichment> {
  // v4 payloads are ~5MB — over Next's 2MB fetch-cache limit — so cache the
  // distilled perf/scoreboard maps in memory (10 min) instead of refetching.
  const key = `${region}/${id.label.toLowerCase()}`;
  const hit = perfCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  try {
    const data = await henrikFetch(
      `/valorant/v4/matches/${encodeURIComponent(region)}/pc/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}?mode=competitive&size=10`,
      600,
    );
    const enriched: V4Enrichment = {
      perf: indexPerformance(data, puuid),
      boards: indexScoreboards(data),
    };
    perfCache.set(key, { data: enriched, expires: Date.now() + 600_000 });
    return enriched;
  } catch {
    return EMPTY_ENRICHMENT;
  }
}

function isStoredMatch(m: unknown): m is StoredMatch {
  if (!m || typeof m !== "object") return false;
  const mm = m as Record<string, any>;
  return (
    typeof mm.meta?.started_at === "string" &&
    typeof mm.meta?.season?.id === "string" &&
    mm.stats && typeof mm.stats.kills === "number" &&
    mm.teams && typeof mm.teams.red === "number" && typeof mm.teams.blue === "number"
  );
}
