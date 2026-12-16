"use client";

import { usePathname, useRouter } from "next/navigation";
import MenuSelect from "@/components/MenuSelect";
import type { WindowKey } from "@/lib/types";

/** Sample-window filter (This Act / Last 20 / Last 50) for the whole
 *  comparison. Lives on the Overview tab; defaults to This Act. */
export default function WindowSelect({ value, baseParams }: { value: WindowKey; baseParams: string }) {
  const router = useRouter();
  const pathname = usePathname();

  function onChange(next: WindowKey) {
    const params = new URLSearchParams(baseParams);
    params.set("window", next);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <MenuSelect
      ariaLabel="Comparison window"
      value={value}
      onChange={(v) => onChange(v as WindowKey)}
      wrapperClassName="w-44 shrink-0"
      options={[
        { value: "act", label: "THIS ACT" },
        { value: "20", label: "LAST 20" },
        { value: "50", label: "LAST 50" },
      ]}
    />
  );
}
