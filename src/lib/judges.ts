export interface JudgePlayerInput {
  label: string;
  score: number;
  rankTier?: string | null;
  rr?: number | null;
  peak?: string | null;
  acs: number;
  kd: number;
  kda: number;
  adr: number;
  winPct: number;
  hsPct: number;
  matches: number;
  wins: number;
  losses: number;
  topAgent?: string | null;
  streak?: string | null;
}

export interface JudgePayload {
  players: JudgePlayerInput[];
  windowLabel: string;
}

export interface JudgeMeta {
  id: string;
  name: string;
  model: string;
  blurb: string;
  persona: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  /** Compact stat lines — keeps reasoning-heavy models fast enough to land. */
  compact?: boolean;
}

export const JUDGES: JudgeMeta[] = [
  {
    id: "analyst",
    name: "THE ANALYST",
    model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    blurb: "Cold and data-only. Trusts the numbers, nothing else.",
    persona:
      "You are THE ANALYST, a cold, clinical esports statistician. Judge purely on the numbers given. Be precise, dry, and unimpressed. Cite the decisive stat gaps. No hype, no slang, no invented stats.",
    temperature: 0.4,
    maxTokens: 2500,
    timeoutMs: 25000,
  },
  {
    id: "hater",
    name: "THE HATER",
    model: "thinkingmachines/inkling-2-mini",
    blurb: "Unhinged. Came here to cook somebody specifically.",
    persona:
      "You are THE HATER, an unhinged Valorant trash-talker judge. Be savage, funny, and specific with the stats — mock the loser using their actual numbers. Roast hard but keep it about gameplay, never protected characteristics. No invented stats.",
    temperature: 0.9,
    maxTokens: 1200,
    timeoutMs: 45000,
    compact: true,
  },
  {
    id: "coach",
    name: "THE COACH",
    model: "poolside/laguna-xs-2.1",
    blurb: "Fair veteran. Quick, honest, allergic to excuses.",
    persona:
      "You are THE COACH, a fair veteran Valorant coach. Give an honest verdict in plain language: who wins and why based on the stats, plus the single most important thing the loser must fix. Encouraging but blunt. No invented stats.",
    temperature: 0.6,
    maxTokens: 800,
    timeoutMs: 12000,
  },
];

function fmt(n: number, digits = 0): string {
  return Number.isFinite(n) ? n.toFixed(digits) : "0";
}

/** Bump whenever personas/format change so cached verdicts don't go stale. */
export const JUDGE_PROMPT_VERSION = 2;

function sampleNote(payload: JudgePayload): string {
  const sizes = payload.players.map((p) => `${p.label}: ${p.matches} matches`).join("; ");
  return `Sample sizes — ${sizes}. Account for unequal samples: discount edges from small samples, and say when your verdict is provisional.`;
}

const JSON_INSTRUCTION = [
  'Reply with ONLY a JSON object (no markdown fences, no other text):',
  '{"winner":"<exact player label you pick>","title":"<max 6 words headline>","body":"<at most 3 short sentences>"}',
  "Use only the stats above — invent nothing.",
];

export function buildPrompt(judge: JudgeMeta, payload: JudgePayload): { system: string; user: string } {
  const intro =
    payload.players.length === 1
      ? `Single Valorant player profile (${payload.windowLabel || "this act"}):`
      : `Valorant player comparison (${payload.windowLabel || "this act"}):`;
  if (judge.compact) {
    const lines = payload.players.map((p) =>
      `- ${p.label} — score ${Math.round(p.score)}${p.rankTier ? `, ${p.rankTier}` : ""}, ACS ${fmt(p.acs)}, K/D ${fmt(p.kd, 2)}, ADR ${fmt(p.adr)}, Win% ${fmt(p.winPct)}`,
    );
    return {
      system: judge.persona,
      user: [
        intro,
        ...lines,
        sampleNote(payload),
        "",
        ...JSON_INSTRUCTION,
      ].join("\n"),
    };
  }
  const lines = payload.players.map((p) => {
    const bits = [
      `${p.label} — score ${Math.round(p.score)}`,
      p.rankTier ? `${p.rankTier}${p.rr != null ? ` (${p.rr} RR)` : ""}` : "rank unknown",
      p.peak ? `peak ${p.peak}` : null,
      `ACS ${fmt(p.acs)}`,
      `K/D ${fmt(p.kd, 2)}`,
      `KDA ${fmt(p.kda, 2)}`,
      `ADR ${fmt(p.adr)}`,
      `Win% ${fmt(p.winPct)}`,
      `HS% ${fmt(p.hsPct)}`,
      `${p.wins}W-${p.losses}L in ${p.matches} matches`,
      p.topAgent ? `main ${p.topAgent}` : null,
      p.streak ? `streak ${p.streak}` : null,
    ].filter(Boolean);
    return `- ${bits.join(", ")}`;
  });

  const user = [
    intro,
    ...lines,
    sampleNote(payload),
    "",
    ...JSON_INSTRUCTION,
  ].join("\n");

  return { system: judge.persona, user };
}

export interface ParsedJudgeOutput {
  winner: string | null;
  title: string | null;
  body: string;
}

/**
 * Parse a judge response: structured JSON first, legacy "Winner: X" text as fallback.
 * Always returns a renderable body.
 */
export function parseJudgeOutput(text: string, labels: string[]): ParsedJudgeOutput {
  const trimmed = text.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const obj = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const body = typeof obj.body === "string" ? obj.body.trim() : "";
      if (body) {
        const winnerRaw = typeof obj.winner === "string" ? obj.winner : "";
        const winner =
          labels.find((l) => l.toLowerCase() === winnerRaw.trim().toLowerCase()) ??
          labels.find(
            (l) => l.split("#")[0].trim().toLowerCase() === winnerRaw.split("#")[0].trim().toLowerCase() && winnerRaw.trim(),
          ) ??
          null;
        return {
          winner,
          title: typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, 80) : null,
          body,
        };
      }
    } catch {
      // not valid JSON — try salvage below (truncated outputs are common)
    }
  }
  // Salvage fields from malformed/truncated JSON via regex.
    const wM = text.match(/"winner"\s*:\s*"([^"]+)"/i);
    const tM = text.match(/"title"\s*:\s*"([^"]+)"/i);
    const bM = text.match(/"body"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/);
    if (bM && bM[1].trim()) {
      const winnerRaw = wM?.[1]?.trim() ?? "";
      const winner =
        labels.find((l) => l.toLowerCase() === winnerRaw.toLowerCase()) ??
        labels.find(
          (l) => winnerRaw && l.split("#")[0].trim().toLowerCase() === winnerRaw.split("#")[0].trim().toLowerCase(),
        ) ??
        null;
      return { winner, title: tM?.[1]?.trim() || null, body: bM[1].trim() };
    }
  const winner = parseWinner(trimmed, labels);
  const body = trimmed
    .split("\n")
    .filter((line) => !/^\s*Winner:/i.test(line))
    .join("\n")
    .trim();
  return { winner, title: null, body: body || trimmed };
}

export function parseWinner(text: string, labels: string[]): string | null {
  const m = text.match(/Winner:\s*(.+)/i);
  if (!m) return null;
  const picked = m[1].trim();
  const byLabel = labels.find((l) => l.toLowerCase() === picked.toLowerCase());
  if (byLabel) return byLabel;
  const pickedName = picked.split("#")[0].trim().toLowerCase();
  return labels.find((l) => l.split("#")[0].trim().toLowerCase() === pickedName) ?? null;
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Validate/normalize an untrusted request body into a judge payload. */
export function validateJudgePayload(raw: unknown): JudgePayload | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, any>;
  if (!Array.isArray(body.players) || body.players.length < 1 || body.players.length > 5) return null;
  const players: JudgePlayerInput[] = [];
  for (const p of body.players) {
    if (!p || typeof p.label !== "string") return null;
    const label = p.label.trim().slice(0, 48);
    if (!/^[^#\s][^#]*#[^\s#]+$/.test(label)) return null;
    // Round metrics so tiny stat drift doesn't bust the persistent judge cache.
    const r2 = (n: number) => Math.round(n * 100) / 100;
    players.push({
      label,
      score: Math.round(Math.min(100, Math.max(0, num(p.score)))),
      rankTier: typeof p.rankTier === "string" ? p.rankTier.slice(0, 32) : null,
      rr: p.rr == null ? null : Math.round(num(p.rr)),
      peak: typeof p.peak === "string" ? p.peak.slice(0, 32) : null,
      acs: Math.round(num(p.acs)), kd: r2(num(p.kd)), kda: r2(num(p.kda)), adr: Math.round(num(p.adr)),
      winPct: Math.round(num(p.winPct)), hsPct: Math.round(num(p.hsPct)),
      matches: Math.round(num(p.matches)), wins: Math.round(num(p.wins)), losses: Math.round(num(p.losses)),
      topAgent: typeof p.topAgent === "string" ? p.topAgent.slice(0, 24) : null,
      streak: typeof p.streak === "string" ? p.streak.slice(0, 8) : null,
    });
  }
  return {
    players,
    windowLabel: typeof body.windowLabel === "string" ? body.windowLabel.slice(0, 48) : "",
  };
}
