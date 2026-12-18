import { getStoredMatchesPage, HenrikError } from "@/lib/henrik";
import { getRankIcons } from "@/lib/ranks";
import { summarizeRecentGames } from "@/lib/recent";
import { createRateLimiter } from "@/lib/rateLimit";
import type { RecentGame } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const PAGE_SIZE = 10;
const MAX_PAGE = 20;
const MAX_PLAYERS = 5;
const REGIONS = new Set(["na", "eu", "ap", "br", "kr", "latam"]);
const MODES = new Set(["competitive", "unrated"]);

// Light per-instance abuse guard: each page costs real Henrik rate units.
const rateLimited = createRateLimiter(20);

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : "unknown";
}

interface PlayerInput {
  name: string;
  tag: string;
  region: string;
}

function parseBody(raw: unknown): { players: PlayerInput[]; mode?: string; page: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  if (!Array.isArray(body.players) || body.players.length < 1 || body.players.length > MAX_PLAYERS) return null;
  const players: PlayerInput[] = [];
  for (const p of body.players) {
    if (!p || typeof p !== "object") return null;
    const rec = p as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim() : "";
    const tag = typeof rec.tag === "string" ? rec.tag.trim() : "";
    const region = typeof rec.region === "string" ? rec.region.trim().toLowerCase() : "";
    if (!name || name.length > 32 || /\s/.test(name)) return null;
    if (!tag || tag.length > 16 || /[#\s]/.test(tag)) return null;
    if (!REGIONS.has(region)) return null;
    players.push({ name, tag, region });
  }
  const mode = typeof body.mode === "string" && MODES.has(body.mode) ? body.mode : undefined;
  const pageRaw = typeof body.page === "number" ? body.page : Number(body.page);
  if (!Number.isInteger(pageRaw) || pageRaw < 1 || pageRaw > MAX_PAGE) return null;
  return { players, mode, page: pageRaw };
}

/**
 * One more page of a player's stored matches for the recent-games list.
 * Summary only (no v4 detail) so it stays cheap; detail is a separate concern.
 */
export async function POST(req: Request) {
  if (rateLimited(clientIp(req))) {
    return Response.json({ error: "rate limited" }, { status: 429 });
  }
  const body = parseBody(await req.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid payload" }, { status: 400 });

  const rankIcons = getRankIcons();
  const players = await Promise.all(
    body.players.map(async (p) => {
      try {
        const page = await getStoredMatchesPage(
          p.region,
          { name: p.name, tag: p.tag, label: `${p.name}#${p.tag}` },
          { mode: body.mode, size: PAGE_SIZE, page: body.page },
        );
        const games: RecentGame[] = summarizeRecentGames(page.matches, PAGE_SIZE).map((g) => ({
          ...g,
          tierIconUrl: g.tier != null ? (rankIcons.get(g.tier)?.small ?? null) : null,
        }));
        return { games, hasMore: page.hasMore };
      } catch (e) {
        const message = e instanceof HenrikError ? e.message : "Could not load more matches.";
        return { games: [] as RecentGame[], hasMore: false, error: message };
      }
    }),
  );

  return Response.json({ players });
}
