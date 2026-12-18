/** In-memory sliding-window limiter (per instance). Returns true when over the cap. */
export function createRateLimiter(maxPerMinute: number): (key: string) => boolean {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
    list.push(now);
    hits.set(key, list);
    return list.length > maxPerMinute;
  };
}
