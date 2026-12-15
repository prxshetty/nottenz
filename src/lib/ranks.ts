import { cache } from "react";

export interface RankIcon {
  name: string | null;
  small: string | null;
  large: string | null;
  /** Tier accent colour ("rrggbb" from the API) normalized to #rrggbb. */
  color: string | null;
}

const TIERS_URL = "https://valorant-api.com/v1/competitivetiers?language=en-US";

/** Pure normalizer: latest episode dataset, tier number -> icons. Exported for tests. */
export function normalizeRankIcons(raw: unknown): Map<number, RankIcon> {
  const map = new Map<number, RankIcon>();
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data) || !data.length) return map;
  // Datasets arrive oldest episode first; the last is current.
  for (let i = data.length - 1; i >= 0; i--) {
    const tiers = (data[i] as { tiers?: unknown })?.tiers;
    if (!Array.isArray(tiers) || !tiers.length) continue;
    for (const t of tiers) {
      if (!t || typeof t !== "object") continue;
      const rec = t as Record<string, any>;
      if (typeof rec.tier !== "number") continue;
      map.set(rec.tier, {
        name: typeof rec.tierName === "string" ? rec.tierName : null,
        small: typeof rec.smallIcon === "string" ? rec.smallIcon : null,
        large: typeof rec.largeIcon === "string" ? rec.largeIcon : null,
        color:
          typeof rec.color === "string" && /^[0-9a-fA-F]{6,8}$/.test(rec.color)
            ? `#${rec.color.slice(0, 6)}`
            : null,
      });
    }
    break;
  }
  return map;
}

/** Server-side only. Static game metadata — cached for a week via fetch cache. */
export const getRankIcons = cache(async (): Promise<Map<number, RankIcon>> => {
  try {
    const res = await fetch(TIERS_URL, { next: { revalidate: 604800 } });
    if (!res.ok) return new Map();
    return normalizeRankIcons(await res.json());
  } catch {
    return new Map();
  }
});
