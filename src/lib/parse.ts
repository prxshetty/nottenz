import type { RiotId } from "./types";

/**
 * Accepts a tracker.gg profile URL, a bare "Name#TAG", or "Name%23TAG".
 * Returns null for anything that doesn't look like a Riot ID.
 */
export function parsePlayerInput(raw: string): RiotId | null {
  if (!raw) return null;
  let text = raw.trim();
  if (!text) return null;

  // tracker.gg URL: .../profile/riot/<Name%23TAG>/overview?...
  const urlMatch = text.match(/profile\/riot\/([^/?#]+)/i);
  if (urlMatch) {
    text = safeDecode(urlMatch[1]);
  } else if (/^https?:\/\//i.test(text)) {
    return null; // some other URL — not a player we can resolve
  } else {
    text = safeDecode(text);
  }

  const hash = text.indexOf("#");
  if (hash <= 0 || hash === text.length - 1) return null;
  const name = text.slice(0, hash).trim();
  const tag = text.slice(hash + 1).trim();
  if (!name || !tag || name.length > 32 || tag.length > 12) return null;
  if (/[\s#/?]/.test(tag)) return null;

  return { name, tag, label: `${name}#${tag}` };
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export const MAX_PLAYERS = 5;

/**
 * Resolve the player list from result-page query params (repeated `p=`).
 * Invalid entries are dropped; the list is capped at MAX_PLAYERS.
 */
export function parsePlayers(params: {
  p?: string | string[];
}): RiotId[] {
  const raw: string[] = [];
  if (params.p !== undefined) {
    raw.push(...(Array.isArray(params.p) ? params.p : [params.p]));
  }
  const parsed: RiotId[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const id = parsePlayerInput(r);
    if (!id) continue;
    const key = id.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parsed.push(id);
    if (parsed.length >= MAX_PLAYERS) break;
  }
  return parsed;
}

/** Selected act season id, or "latest" (newest act). */
export function parseAct(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = typeof v === "string" ? v.trim() : "";
  return trimmed || "latest";
}
