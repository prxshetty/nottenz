"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Wraps the overview profile cards + chart + matches. The chart only
 *  shows while at least one profile card is expanded (compact card view
 *  already carries the headline stats); matches always stay visible. */
export default function OverviewGate({
  chart,
  matches,
  defaultChartVisible,
  children,
}: {
  chart: ReactNode;
  matches: ReactNode;
  defaultChartVisible: boolean;
  children: ReactNode;
}) {
  const [anyOpen, setAnyOpen] = useState(defaultChartVisible);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sync = () => {
      setAnyOpen(Array.from(root.querySelectorAll("details")).some((d) => (d as HTMLDetailsElement).open));
    };
    // <details> toggle events don't bubble, but a capture listener on an
    // ancestor still receives them during the capture phase.
    root.addEventListener("toggle", sync, true);
    return () => root.removeEventListener("toggle", sync, true);
  }, []);

  return (
    <div ref={rootRef}>
      {children}
      <div className={anyOpen ? "mt-6" : "hidden"}>{chart}</div>
      {matches}
    </div>
  );
}
