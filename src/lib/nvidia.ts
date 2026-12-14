import { buildPrompt, parseJudgeOutput, type JudgeMeta, type JudgePayload } from "./judges";

export interface JudgeResult {
  judgeId: string;
  name: string;
  model: string;
  status: "done" | "error";
  text?: string;
  title?: string | null;
  winner?: string | null;
  ms: number;
  cached?: boolean;
  error?: string;
}

const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";

/** Server-side only (NVIDIA_API_KEY). One judge call, never throws. */
export async function callJudge(judge: JudgeMeta, payload: JudgePayload): Promise<JudgeResult> {
  const t0 = Date.now();
  const done = (
    extra: Omit<JudgeResult, "judgeId" | "name" | "model" | "ms">,
  ): JudgeResult => ({
    judgeId: judge.id,
    name: judge.name,
    model: judge.model,
    ms: Date.now() - t0,
    ...extra,
  });
  const key = process.env.NVIDIA_API_KEY;
  if (!key) return done({ status: "error", error: "NVIDIA_API_KEY not configured" });

  const { system, user } = buildPrompt(judge, payload);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: judge.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: judge.temperature,
        max_tokens: judge.maxTokens,
        stream: false,
      }),
      signal: AbortSignal.timeout(judge.timeoutMs),
    });
    if (res.status === 429) return done({ status: "error", error: "Rate limited — judge is overwhelmed" });
    if (!res.ok) return done({ status: "error", error: `Model unavailable (HTTP ${res.status})` });
    const json = (await res.json()) as any;
    const content: unknown = json?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      return done({ status: "error", error: "Judge returned nothing usable" });
    }
    const parsed = parseJudgeOutput(content, payload.players.map((p) => p.label));
    return done({
      status: "done",
      text: parsed.body,
      title: parsed.title,
      winner: parsed.winner,
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return done({ status: "error", error: timedOut ? "Judge took too long" : "Judge unreachable" });
  }
}
