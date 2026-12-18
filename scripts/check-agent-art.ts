/**
 * Weekly drift check (CI): reports game data that changed upstream but not
 * locally. Exit code stays 0; the workflow turns the report into a GitHub issue.
 * - agents with no local px art in public/agents-px
 * - rank tiers missing from src/lib/static/rankTiers.generated.ts
 */
import { appendFile } from "node:fs/promises";
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { agentSlug } from "../src/lib/agentPx.ts";
import { normalizeRankIcons } from "../src/lib/ranks.ts";
import { RANK_TIER_ASSETS } from "../src/lib/static/rankTiers.generated.ts";

const AGENTS_URL = "https://valorant-api.com/v1/agents?language=en-US&isPlayableCharacter=true";
const TIERS_URL = "https://valorant-api.com/v1/competitivetiers?language=en-US";

async function main() {
  const pxDir = join(process.cwd(), "public", "agents-px");
  const haveArt = new Set(
    existsSync(pxDir)
      ? readdirSync(pxDir).filter((f) => f.endsWith(".png")).map((f) => f.replace(/\.png$/, ""))
      : [],
  );
  const agentRes = await fetch(AGENTS_URL);
  if (!agentRes.ok) throw new Error(`agents: HTTP ${agentRes.status}`);
  const agents = ((await agentRes.json()) as { data?: { displayName?: string }[] }).data ?? [];
  const missingAgents = agents
    .map((a) => a.displayName)
    .filter((name): name is string => !!name)
    .filter((name) => !haveArt.has(agentSlug(name)));

  const tierRes = await fetch(TIERS_URL);
  if (!tierRes.ok) throw new Error(`competitivetiers: HTTP ${tierRes.status}`);
  const missingTiers = [...normalizeRankIcons(await tierRes.json()).keys()]
    .filter((tier) => !(tier in RANK_TIER_ASSETS))
    .sort((a, b) => a - b);

  const report: string[] = [];
  if (missingAgents.length) report.push(`Agents without px art: ${missingAgents.join(", ")}`);
  if (missingTiers.length) report.push(`Rank tiers not in local snapshot: ${missingTiers.join(", ")}`);
  console.log(report.join("\n") || "Game assets up to date.");

  const out = process.env.GITHUB_OUTPUT;
  if (out) {
    await appendFile(out, `missing_agents=${missingAgents.join(", ")}\n`);
    await appendFile(out, `missing_tiers=${missingTiers.join(", ")}\n`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
