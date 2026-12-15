"use client";

import { usePathname, useRouter } from "next/navigation";
import type { WindowKey } from "@/lib/types";

/** Post-submit window filter living in the result header. */
export default function WindowSelect({ value, baseParams }: { value: WindowKey; baseParams: string }) {
  const router = useRouter();
  const pathname = usePathname();

  function onChange(next: WindowKey) {
    const params = new URLSearchParams(baseParams);
    params.set("window", next);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <select
      aria-label="Comparison window"
      value={value}
      onChange={(e) => onChange(e.target.value as WindowKey)}
      className="cursor-pointer bg-panel border border-line px-2.5 py-1.5 text-[11px] sm:text-xs font-bold tracking-wider outline-none focus:border-valorant transition-colors"
    >
      <option value="act">THIS ACT</option>
      <option value="20">LAST 20</option>
      <option value="50">LAST 50</option>
    </select>
  );
}
