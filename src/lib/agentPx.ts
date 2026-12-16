/** Local generated agent portraits (public/agents-px/<slug>.png):
 *  transparent pixel-anime redraws. Slug: lowercase alnum. Not every
 *  agent has one yet — the server passes the finished slugs down and
 *  components fall back to the original icon for the rest. */
export function agentSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function agentPxUrl(name: string): string {
  return `/agents-px/${agentSlug(name)}.png`;
}
