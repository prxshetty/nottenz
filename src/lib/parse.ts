import type { RiotId, WindowKey } from "./types";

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
 * Resolve the player list from result-page query params.
 * Supports the modern repeated `p=` params and the legacy `a=`/`b=` pair.
 * Invalid entries are dropped; the list is capped at MAX_PLAYERS.
 */
export function parsePlayers(params: {
  p?: string | string[];
  a?: string | string[];
  b?: string | string[];
}): RiotId[] {
  const raw: string[] = [];
  if (params.p !== undefined) {
    raw.push(...(Array.isArray(params.p) ? params.p : [params.p]));
  } else {
    if (params.a !== undefined) raw.push(...(Array.isArray(params.a) ? params.a : [params.a]));
    if (params.b !== undefined) raw.push(...(Array.isArray(params.b) ? params.b : [params.b]));
  }
  const parsed: RiotId[] = [];
  for (const r of raw) {
    const id = parsePlayerInput(r);
    if (id) parsed.push(id);
    if (parsed.length >= MAX_PLAYERS) break;
  }
  return parsed;
}

export function parseWindow(raw: string | string[] | undefined): WindowKey {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === "20" || v === "50" ? v : "act";
}

export function windowLabel(w: WindowKey, seasonShort?: string): string {
  if (w === "20") return "Last 20 matches";
  if (w === "50") return "Last 50 matches";
  return seasonShort ? `This Act (${seasonShort})` : "This Act";
}
