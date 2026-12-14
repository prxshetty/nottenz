/**
 * Minimal Upstash/Vercel-KV REST client (no SDK needed).
 * Active only when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 * (or the KV_REST_API_* aliases Vercel injects) are configured.
 * Any failure degrades silently to "no persistent cache".
 */
function kvConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

export function kvEnabled(): boolean {
  return kvConfig() !== null;
}

export async function kvGet(key: string): Promise<string | null> {
  const cfg = kvConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string | null };
    return typeof json.result === "string" ? json.result : null;
  } catch {
    return null;
  }
}

export async function kvSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  const cfg = kvConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([value, "EX", ttlSeconds]),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // best-effort cache — never fail a request over it
  }
}
