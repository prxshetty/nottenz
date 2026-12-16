"use client";

import MenuSelect from "@/components/MenuSelect";

export type ModeFilter = "ranked" | "unranked" | "all";

/** Mode filter shared by Matches and Agents (custom checkmark dropdown). */
export default function ModeSelect({
  value,
  onChange,
  wrapperClassName = "w-44",
  triggerClassName,
}: {
  value: ModeFilter;
  onChange: (v: ModeFilter) => void;
  wrapperClassName?: string;
  triggerClassName?: string;
}) {
  return (
    <MenuSelect
      ariaLabel="Mode"
      value={value}
      onChange={(v) => onChange(v as ModeFilter)}
      wrapperClassName={wrapperClassName}
      triggerClassName={triggerClassName}
      options={[
        { value: "ranked", label: "RANKED" },
        { value: "unranked", label: "UNRANKED" },
        { value: "all", label: "ALL MODES" },
      ]}
    />
  );
}
