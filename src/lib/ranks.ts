import { RANK_TIER_ASSETS } from "./static/rankTiers.generated";

export interface RankIcon {
  name: string | null;
  small: string | null;
  /** Tier accent colour ("rrggbb" from the API) normalized to #rrggbb. */
  color: string | null;
}

/** Pure normalizer for the valorant-api.com competitivetiers payload (exported for tests + scripts/sync-rank-assets.ts). */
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

const RANK_ICONS = new Map<number, RankIcon>(
  Object.entries(RANK_TIER_ASSETS).map(([tier, icon]) => [Number(tier), icon]),
);

/**
 * Tier -> crest, served from public/ranks (committed snapshot of
 * valorant-api.com). Refresh with `npm run sync:ranks` when Riot adds tiers.
 */
export function getRankIcons(): Map<number, RankIcon> {
  return RANK_ICONS;
}
