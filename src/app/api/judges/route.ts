import { createHash } from "node:crypto";
import { JUDGES, JUDGE_PROMPT_VERSION, validateJudgePayload, type JudgePayload } from "@/lib/judges";
import { kvGet, kvSet } from "@/lib/kv";
import { callJudge, type JudgeResult } from "@/lib/nvidia";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Per-instance memory cache in front of persistent KV (when configured).
// KV is what makes shared links show the same judge answers on any instance.
const resultCache = new Map<string, { result: JudgeResult; expires: number }>();
const ipHits = new Map<string, number[]>();
const CACHE_TTL_MS = 15 * 60 * 1000;
const KV_TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_REQUESTS_PER_MIN = 6;

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : "unknown";
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (ipHits.get(ip) ?? []).filter((t) => now - t < 60_000);
  hits.push(now);
  ipHits.set(ip, hits);
  return hits.length > MAX_REQUESTS_PER_MIN;
}

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  const payload: JudgePayload | null = validateJudgePayload(raw);
  if (!payload) {
    return Response.json({ error: "invalid payload" }, { status: 400 });
  }
  if (rateLimited(clientIp(req))) {
    return Response.json({ error: "rate limited" }, { status: 429 });
  }
  if (!process.env.NVIDIA_API_KEY) {
    return Response.json({ error: "judges not configured" }, { status: 503 });
  }

  const hash = createHash("sha256")
    .update(JSON.stringify({ v: JUDGE_PROMPT_VERSION, payload }))
    .digest("hex");
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let pending = JUDGES.length;
      let closed = false;
      const emit = (r: JudgeResult) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(r) + "\n"));
        } catch {
          closed = true;
          return;
        }
        if (--pending === 0) {
          closed = true;
          controller.close();
        }
      };

      for (const judge of JUDGES) {
        const cacheKey = `${judge.id}:${hash}`;
        const hit = resultCache.get(cacheKey);
        if (hit && hit.expires > Date.now()) {
          queueMicrotask(() => emit({ ...hit.result, cached: true, ms: 0 }));
          continue;
        }
        void (async () => {
          // Persistent cache (KV) — survives instances, so shared links
          // replay the exact same judge answers.
          const kvRaw = await kvGet(cacheKey);
          if (kvRaw) {
            try {
              const result = JSON.parse(kvRaw) as JudgeResult;
              resultCache.set(cacheKey, { result, expires: Date.now() + CACHE_TTL_MS });
              emit({ ...result, cached: true, ms: 0 });
              return;
            } catch {
              // corrupted entry — fall through to a live call
            }
          }
          const r = await callJudge(judge, payload).catch(() => ({
            judgeId: judge.id,
            name: judge.name,
            model: judge.model,
            status: "error" as const,
            error: "Judge failed",
            ms: 0,
          }));
          // Cache successes (memory 15m + KV 30d); failures only 60s in memory
          // so a flaky judge doesn't burn the shared rate budget every view.
          const ttl = r.status === "done" ? CACHE_TTL_MS : 60_000;
          resultCache.set(cacheKey, { result: r, expires: Date.now() + ttl });
          if (r.status === "done") {
            await kvSet(cacheKey, JSON.stringify(r), KV_TTL_SECONDS);
          }
          emit(r);
        })();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
