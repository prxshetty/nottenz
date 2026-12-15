import { cache } from "react";

export interface MapImage {
  splash: string | null;
  icon: string | null;
}

const MAPS_URL = "https://valorant-api.com/v1/maps?language=en-US";

/** Pure normalizer: displayName (lowercase) -> splash/minimap URLs. Exported for tests. */
export function normalizeMaps(raw: unknown): Map<string, MapImage> {
  const map = new Map<string, MapImage>();
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) return map;
  for (const m of data) {
    if (!m || typeof m !== "object") continue;
    const rec = m as Record<string, any>;
    const name = typeof rec.displayName === "string" ? rec.displayName : null;
    if (!name) continue;
    // Training-range style entries have no splash in competitive use; still keep icon.
    map.set(name.toLowerCase(), {
      splash: typeof rec.splash === "string" ? rec.splash : null,
      icon: typeof rec.displayIcon === "string" ? rec.displayIcon : null,
    });
  }
  return map;
}

export function resolveMapImage(map: Map<string, MapImage>, name: string): MapImage | null {
  return map.get(name.toLowerCase()) ?? null;
}

/** Server-side only. Static game metadata — cached for a week via fetch cache. */
export const getMapImages = cache(async (): Promise<Map<string, MapImage>> => {
  try {
    const res = await fetch(MAPS_URL, { next: { revalidate: 604800 } });
    if (!res.ok) return new Map();
    return normalizeMaps(await res.json());
  } catch {
    return new Map();
  }
});
