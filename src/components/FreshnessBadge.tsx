"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Header chip showing when these results were rendered, plus a deliberate
 * refresh that bypasses the Henrik fetch cache for one request
 * (?fresh=<timestamp> makes every click a distinct URL).
 */
export default function FreshnessBadge({ at, fresh }: { at: string; fresh: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [time, setTime] = useState<string | null>(null);

  // Formatted client-side so it follows the viewer's timezone (and avoids a
  // server/client locale hydration mismatch).
  useEffect(() => {
    setTime(new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  }, [at]);

  const refresh = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("fresh", String(Date.now()));
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex shrink-0 items-center gap-2">
      <span className={`font-pixel text-base sm:text-lg leading-none ${fresh ? "text-win" : "text-zinc-500"}`}>
        {fresh ? "LIVE" : `AS OF ${time ?? "…"}`}
      </span>
      <button
        type="button"
        onClick={refresh}
        aria-label="Refresh stats"
        title="Fetch the latest data from Henrik"
        className="px-select flex h-[41px] items-center px-2 hover:border-pix"
      >
        <span aria-hidden className="font-pixel text-xl leading-none">↻</span>
      </button>
    </div>
  );
}
