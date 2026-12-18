import { cache } from "react";

export interface AgentImage {
  uuid: string;
  name: string;
  /** Small bust portrait — good as an avatar. */
  icon: string | null;
  portrait: string | null;
  bg: string | null;
}

const AGENTS_URL =
  "https://valorant-api.com/v1/agents?language=en-US&isPlayableCharacter=true";

/** Pure normalizer for the valorant-api.com agents payload (exported for tests). */
export function normalizeAgents(raw: unknown): Map<string, AgentImage> {
  const map = new Map<string, AgentImage>();
  const data = (raw as { data?: unknown })?.data;
  if (!Array.isArray(data)) return map;
  for (const a of data) {
    if (!a || typeof a !== "object") continue;
    const rec = a as Record<string, any>;
    const uuid = typeof rec.uuid === "string" ? rec.uuid : null;
    const name = typeof rec.displayName === "string" ? rec.displayName : null;
    if (!uuid && !name) continue;
    const entry: AgentImage = {
      uuid: uuid ?? "",
      name: name ?? "",
      icon: typeof rec.displayIcon === "string" ? rec.displayIcon : null,
      portrait: typeof rec.fullPortrait === "string" ? rec.fullPortrait : null,
      bg: typeof rec.background === "string" ? rec.background : null,
    };
    if (uuid) map.set(uuid, entry);
    if (name) map.set(name.toLowerCase(), entry);
  }
  return map;
}

export function resolveAgentImage(
  map: Map<string, AgentImage>,
  uuid?: string | null,
  name?: string | null,
): AgentImage | null {
  if (uuid && map.has(uuid)) return map.get(uuid)!;
  if (name) return map.get(name.toLowerCase()) ?? null;
  return null;
}

/** Server-side only. Static game metadata — cached for a week via fetch cache. */
export async function loadAgentImages(): Promise<Map<string, AgentImage>> {
  try {
    const res = await fetch(AGENTS_URL, { next: { revalidate: 604800 } });
    if (!res.ok) return new Map();
    return normalizeAgents(await res.json());
  } catch {
    return new Map();
  }
}

/** Per-request memo of loadAgentImages for server renders. */
export const getAgentImages = cache(loadAgentImages);
