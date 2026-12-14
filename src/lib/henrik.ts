import type { RankInfo, RiotId } from "./types";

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
}

export async function getAccount(id: RiotId): Promise<AccountInfo> {
  const data = await henrikFetch(
    `/valorant/v1/account/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}`,
    3600,
  );
  const d = (data as { data?: Record<string, unknown> })?.data;
  if (!d || typeof d.region !== "string" || typeof d.puuid !== "string") {
    throw new HenrikError("Unexpected account response from stats API.", 502);
  }
  return {
    puuid: d.puuid,
    region: d.region,
    accountLevel: typeof d.account_level === "number" ? d.account_level : 0,
  };
}

export async function getRank(region: string, id: RiotId): Promise<RankInfo | null> {
  try {
    const data = await henrikFetch(
      `/valorant/v1/mmr/${encodeURIComponent(region)}/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}`,
      300,
    );
    const d = (data as { data?: Record<string, unknown> })?.data;
    if (!d) return null;
    return {
      tierName: typeof d.currenttierpatched === "string" ? d.currenttierpatched : "Unrated",
      tierId: typeof d.currenttier === "number" ? d.currenttier : 0,
      rr: typeof d.ranking_in_tier === "number" ? d.ranking_in_tier : 0,
      elo: typeof d.elo === "number" ? d.elo : 0,
    };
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
  };
  stats: {
    character: { name: string };
    score: number;
    kills: number;
    deaths: number;
    assists: number;
    shots: { head: number; body: number; leg: number };
    damage: { made: number; received: number };
    team: string;
  };
  teams: { red: number; blue: number };
}

export async function getStoredMatches(region: string, id: RiotId): Promise<StoredMatch[]> {
  const data = await henrikFetch(
    `/valorant/v1/stored-matches/${encodeURIComponent(region)}/${encodeURIComponent(id.name)}/${encodeURIComponent(id.tag)}?mode=competitive`,
    600,
  );
  const arr = (data as { data?: unknown })?.data;
  if (!Array.isArray(arr)) {
    throw new HenrikError("Unexpected match history response from stats API.", 502);
  }
  return arr.filter(isStoredMatch).sort((a, b) => b.meta.started_at.localeCompare(a.meta.started_at));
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
