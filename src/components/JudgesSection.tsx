"use client";

import { useEffect, useRef, useState } from "react";
import { JUDGES, type JudgePayload } from "@/lib/judges";
import type { JudgeResult } from "@/lib/nvidia";

type JudgeState =
  | { status: "waiting" }
  | { status: "done"; result: JudgeResult }
  | { status: "error"; error: string };

const INITIAL: Record<string, JudgeState> = Object.fromEntries(
  JUDGES.map((j) => [j.id, { status: "waiting" } satisfies JudgeState]),
);

export default function JudgesSection({ payload }: { payload: JudgePayload }) {
  const sectionRef = useRef<HTMLElement>(null);
  const startedRef = useRef(false);
  const [states, setStates] = useState<Record<string, JudgeState>>(INITIAL);
  const [consensus, setConsensus] = useState<string | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const start = async () => {
      if (startedRef.current) return;
      startedRef.current = true;
      try {
        const res = await fetch("/api/judges", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok || !res.body) {
          for (const j of JUDGES) {
            setStates((prev) => ({ ...prev, [j.id]: { status: "error", error: "Judges unavailable right now" } }));
          }
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const picks: string[] = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const r = JSON.parse(line) as JudgeResult;
              if (r.status === "done" && r.winner) picks.push(r.winner);
              setStates((prev) => ({
                ...prev,
                [r.judgeId]:
                  r.status === "done"
                    ? { status: "done", result: r }
                    : { status: "error", error: r.error ?? "Judge unavailable" },
              }));
            } catch {
              // partial line — wait for more chunks
            }
          }
        }
        if (picks.length) {
          const counts = new Map<string, number>();
          for (const p of picks) counts.set(p, (counts.get(p) ?? 0) + 1);
          const [top, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
          setConsensus(n > 1 ? `${top} — ${n} of ${picks.length} judges agree` : null);
        }
      } catch {
        for (const j of JUDGES) {
          setStates((prev) =>
            prev[j.id].status === "waiting"
              ? { ...prev, [j.id]: { status: "error", error: "Judges unreachable" } }
              : prev,
          );
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          void start();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // payload is stable for a given result page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section ref={sectionRef}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-2xl sm:text-3xl">
          AI JUDGES<span className="text-valorant">.</span>
        </h2>
        {consensus && (
          <span className="text-xs font-bold tracking-widest text-valorant text-right">{consensus.toUpperCase()}</span>
        )}
      </div>
      <p className="text-zinc-500 text-sm mt-1">
        Three independent verdicts. They don&apos;t confer. Bias is their problem, not ours.
      </p>

      <div className="grid gap-4 mt-5 md:grid-cols-3">
        {JUDGES.map((judge) => {
          const st = states[judge.id];
          return (
            <article key={judge.id} className="border border-line bg-panel p-5">
              <h3 className="font-display text-lg leading-tight">{judge.name}</h3>
              <p className="text-[11px] text-zinc-500 mt-0.5">{judge.blurb}</p>

              {st.status === "waiting" && (
                <div className="mt-2 flex flex-col items-center gap-1.5 py-3 text-center">
                  <div className="sprite-loader-xs" aria-hidden />
                  <p className="text-sm text-zinc-500">Deliberating…</p>
                </div>
              )}
              {st.status === "error" && (
                <p className="mt-4 text-sm text-zinc-500">
                  <span className="text-valorant font-bold">✕</span> {st.error}. The numbers above don&apos;t care.
                </p>
              )}
              {st.status === "done" && (
                <div className="mt-4">
                  {st.result.winner && (
                    <p className="inline-block bg-valorant text-white text-[11px] font-bold tracking-widest px-2.5 py-1 mb-3">
                      PICK: {st.result.winner.toUpperCase()}
                    </p>
                  )}
                  {st.result.title && <p className="font-bold text-sm mb-1.5">{st.result.title}</p>}
                  <p className="text-sm leading-relaxed whitespace-pre-line">{st.result.text}</p>
                  <p className="mt-3 text-[10px] tracking-widest text-zinc-600">
                    {(st.result.ms / 1000).toFixed(1)}S{st.result.cached ? " · CACHED" : ""}
                  </p>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
