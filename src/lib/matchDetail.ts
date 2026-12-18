import { getRawMatchV4 } from "./henrik";
import { kvGet, kvSet } from "./kv";
import { indexMatchDetail, type MatchDetailData } from "./recent";

// Matches are immutable once played, so the KV entry can live a long time.
const KV_TTL_SECONDS = 365 * 24 * 60 * 60;
const MEMORY_TTL_MS = 10 * 60 * 1000;
const memory = new Map<string, { data: MatchDetailData; expires: number }>();

function remember(key: string, data: MatchDetailData, now: number): void {
  for (const [k, v] of memory) if (v.expires <= now) memory.delete(k);
  memory.set(key, { data, expires: now + MEMORY_TTL_MS });
}

/**
 * Full detail for one match, distilled once and shared by every player in it.
 * Memory -> KV (keyed by match id) -> Henrik single-match v4 (a couple of
 * rate units, versus ~10 for the bulk endpoint).
 */
export async function getMatchDetail(region: string, matchId: string): Promise<MatchDetailData> {
  const key = `nottenz:match:${matchId}`;
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && hit.expires > now) return hit.data;

  const cached = await kvGet(key);
  if (cached) {
    try {
      const data = JSON.parse(cached) as MatchDetailData;
      remember(key, data, now);
      return data;
    } catch {
      // corrupted entry — fall through to a live fetch
    }
  }

  const data = indexMatchDetail(await getRawMatchV4(region, matchId));
  remember(key, data, now);
  await kvSet(key, JSON.stringify(data), KV_TTL_SECONDS);
  return data;
}
