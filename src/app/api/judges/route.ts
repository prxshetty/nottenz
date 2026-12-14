import { createHash } from "node:crypto";
import { JUDGES, validateJudgePayload, type JudgePayload } from "@/lib/judges";
import { callJudge, type JudgeResult } from "@/lib/nvidia";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Best-effort per-instance caches (serverless instances are ephemeral).
const resultCache = new Map<string, { result: JudgeResult; expires: number }>();
const ipHits = new Map<string, number[]>();
const CACHE_TTL_MS = 15 * 60 * 1000;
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

  const hash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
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
        callJudge(judge, payload)
          .then((r) => {
            // Cache successes for 15 min; cache failures for 60s so a flaky
            // judge doesn't burn the shared rate budget on every page view.
            const ttl = r.status === "done" ? CACHE_TTL_MS : 60_000;
            resultCache.set(cacheKey, { result: r, expires: Date.now() + ttl });
            emit(r);
          })
          .catch(() =>
            emit({
              judgeId: judge.id,
              name: judge.name,
              model: judge.model,
              status: "error",
              error: "Judge failed",
              ms: 0,
            }),
          );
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
