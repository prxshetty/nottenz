import { loadAgentImages, resolveAgentImage } from "@/lib/agents";
import { HenrikError } from "@/lib/henrik";
import { getMatchDetail } from "@/lib/matchDetail";
import { getRankIcons } from "@/lib/ranks";
import { createRateLimiter } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 30;

const REGIONS = new Set(["na", "eu", "ap", "br", "kr", "latam"]);
const LABEL_RE = /^[^#\s][^#]*#[^\s#]+$/;
const MATCH_ID_RE = /^[0-9a-zA-Z-]{8,64}$/;

const rateLimited = createRateLimiter(20);

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : "unknown";
}

function parseBody(raw: unknown): { region: string; matchId: string; label: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const region = typeof body.region === "string" ? body.region.trim().toLowerCase() : "";
  const matchId = typeof body.matchId === "string" ? body.matchId.trim() : "";
  const label = typeof body.label === "string" ? body.label.trim().slice(0, 48) : "";
  if (!REGIONS.has(region) || !MATCH_ID_RE.test(matchId) || !LABEL_RE.test(label)) return null;
  return { region, matchId, label };
}

/**
 * Lazily fetched detail for one match: this player's performance info plus
 * the shared 10-player scoreboard. Cached by match id (memory + KV).
 */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req))) {
    return Response.json({ error: "rate limited" }, { status: 429 });
  }
  const body = parseBody(await req.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid payload" }, { status: 400 });

  try {
    const detail = await getMatchDetail(body.region, body.matchId);
    const scoreboard = detail.scoreboard;
    if (scoreboard) {
      const rankIcons = getRankIcons();
      const agentImages = await loadAgentImages();
      for (const team of scoreboard.teams) {
        team.avgTierName = team.avgTierId != null ? (rankIcons.get(team.avgTierId)?.name ?? null) : null;
        team.avgTierIconUrl = team.avgTierId != null ? (rankIcons.get(team.avgTierId)?.small ?? null) : null;
        for (const sp of team.players) {
          const img = resolveAgentImage(agentImages, sp.agentUuid, sp.agentName);
          sp.agentImageUrl = img?.icon ?? img?.portrait ?? null;
          sp.tierIconUrl = sp.tier != null ? (rankIcons.get(sp.tier)?.small ?? null) : null;
        }
      }
    }
    return Response.json({
      perf: detail.perfByLabel[body.label.toLowerCase()] ?? null,
      scoreboard,
    });
  } catch (e) {
    if (e instanceof HenrikError) {
      return Response.json({ error: e.message }, { status: e.status });
    }
    return Response.json({ error: "Could not load match detail." }, { status: 500 });
  }
}
