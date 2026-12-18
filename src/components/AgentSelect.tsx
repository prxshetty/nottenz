"use client";

import MenuSelect from "@/components/MenuSelect";
import { agentPxUrl, agentSlug } from "@/lib/agentPx";

export interface AgentSelectOption {
  name: string;
  /** Original icon URL (fallback when no generated portrait exists yet). */
  imageUrl: string | null;
  /** Average Riot performance score for this agent, when known. */
  perf?: number | null;
}

/** Agent filter dropdown with portrait thumbnails (thin wrapper over the
 *  shared MenuSelect; generated transparent portraits render bare). */
export default function AgentSelect({
  agents,
  pxAgents = [],
  value,
  onChange,
  wrapperClassName = "w-44",
}: {
  agents: AgentSelectOption[];
  pxAgents?: string[];
  /** Selected agent name, or "all". */
  value: string;
  onChange: (name: string) => void;
  wrapperClassName?: string;
}) {
  const hasPx = (name: string) => pxAgents.includes(agentSlug(name));
  return (
    <MenuSelect
      ariaLabel="Agent"
      value={value}
      onChange={onChange}
      wrapperClassName={wrapperClassName}
      options={[
        { value: "all", label: "ALL AGENTS" },
        ...agents.map((a) => ({
          value: a.name,
          label: a.name.toUpperCase(),
          imageUrl: hasPx(a.name) ? agentPxUrl(a.name) : a.imageUrl,
          bareImage: hasPx(a.name),
          meta: a.perf != null ? `P${Math.round(a.perf)}` : undefined,
        })),
      ]}
    />
  );
}
