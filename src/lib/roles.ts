export const ROLES = ["Duelist", "Initiator", "Sentinel", "Controller"] as const;
export type Role = (typeof ROLES)[number];

/** Agent (lowercase display name) -> role, per the Valorant API agents list. */
const AGENT_ROLE: Record<string, Role> = {
  astra: "Controller",
  breach: "Initiator",
  brimstone: "Controller",
  chamber: "Sentinel",
  clove: "Controller",
  cypher: "Sentinel",
  deadlock: "Sentinel",
  fade: "Initiator",
  gekko: "Initiator",
  harbor: "Controller",
  hush: "Duelist",
  iso: "Duelist",
  jett: "Duelist",
  "kay/o": "Initiator",
  killjoy: "Sentinel",
  miks: "Controller",
  neon: "Duelist",
  omen: "Controller",
  phoenix: "Duelist",
  raze: "Duelist",
  reyna: "Duelist",
  sage: "Sentinel",
  skye: "Initiator",
  sova: "Initiator",
  tejo: "Initiator",
  veto: "Sentinel",
  viper: "Controller",
  vyse: "Sentinel",
  waylay: "Duelist",
  yoru: "Duelist",
};

export function agentRole(agentName: string): Role | null {
  return AGENT_ROLE[agentName.trim().toLowerCase()] ?? null;
}

export function roleIconUrl(role: Role): string {
  return `/roles/${role.toLowerCase()}.png`;
}
