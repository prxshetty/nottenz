export interface HistoryEntry {
  label: string;
  ts: number;
}

export const HISTORY_KEY = "nottenz:history";
export const MAX_HISTORY = 10;

/** Pure merge: newest labels first, de-duplicated case-insensitively. */
export function mergeHistory(
  existing: HistoryEntry[],
  labels: string[],
  now: number = Date.now(),
): HistoryEntry[] {
  const wanted = new Set(labels.map((l) => l.toLowerCase()));
  const out = existing.filter((e) => !wanted.has(e.label.toLowerCase()));
  for (const label of [...labels].reverse()) {
    out.unshift({ label, ts: now });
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

export function savePlayersToHistory(labels: string[]): HistoryEntry[] {
  const valid = labels.filter(Boolean);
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
