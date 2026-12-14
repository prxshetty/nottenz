export interface HistoryEntry {
  label: string;
  ts: number;
  /** Cached profile-card image URL (from the account endpoint), when known. */
  image?: string | null;
}

export type HistoryInput = string | { label: string; image?: string | null };

export const HISTORY_KEY = "nottenz:history";
export const MAX_HISTORY = 10;

function toEntry(input: HistoryInput, ts: number): HistoryEntry {
  if (typeof input === "string") return { label: input, ts };
  return { label: input.label, ts, image: input.image ?? null };
}

/** Pure merge: newest first, de-duplicated case-insensitively, images preserved/refreshed. */
export function mergeHistory(
  existing: HistoryEntry[],
  items: HistoryInput[],
  now: number = Date.now(),
): HistoryEntry[] {
  const wanted = new Set(items.map((i) => (typeof i === "string" ? i : i.label).toLowerCase()));
  const out = existing.filter((e) => !wanted.has(e.label.toLowerCase()));
  for (const item of [...items].reverse()) {
    out.unshift(toEntry(item, now));
  }
  return out.slice(0, MAX_HISTORY);
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is HistoryEntry =>
        !!e && typeof e.label === "string" && typeof e.ts === "number",
    );
  } catch {
    return [];
  }
}

export function savePlayersToHistory(items: HistoryInput[]): HistoryEntry[] {
  const valid = items.filter((i) => (typeof i === "string" ? i : i.label));
  if (!valid.length || typeof window === "undefined") return loadHistory();
  const merged = mergeHistory(loadHistory(), valid);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
  } catch {
    // storage full/unavailable — history is a nicety, never block the flow
  }
  return merged;
}

export function removeFromHistory(label: string): HistoryEntry[] {
  const next = loadHistory().filter((e) => e.label.toLowerCase() !== label.toLowerCase());
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
