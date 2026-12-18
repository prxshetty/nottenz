"use client";

import { useEffect, useRef, useState } from "react";

/** Pixel sun/moon that orbit on theme change (see .cel-* in globals.css)
 *  and toggle the theme when clicked: both anchor at screen centre and
 *  travel the same clockwise arc — moon out right/sun in from left to
 *  light; sun over the top into the moon's spot (crossfading to moon)
 *  back to dark. Animations arm only after the first toggle so initial
 *  load is settled. Default theme comes from the system (see the
 *  pre-hydration script in layout.tsx); clicking persists a choice. */
const DISC_PATTERNS: Record<number, number[]> = {
  6: [1, 3, 4, 5, 6, 6, 6, 6, 6, 5, 4, 3, 1],
  3: [1, 2, 3, 3, 3, 2, 1],
};

function discRows(radius: number) {
  const pattern = DISC_PATTERNS[radius];
  if (pattern) return pattern.map((half, i) => ({ y: i - radius, half }));
  const rows: { y: number; half: number }[] = [];
  for (let y = -radius; y <= radius; y++) {
    const half = Math.floor(Math.sqrt(radius * radius - y * y));
    if (half > 0) rows.push({ y, half });
  }
  return rows;
}

const R = 6;
const CELL = 20;
const SIZE = (R * 2 + 1) * CELL;

function PixelDisc({ fill, craterFill }: { fill: string; craterFill?: string }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full" style={{ shapeRendering: "crispEdges" }} aria-hidden>
      {discRows(R).map(({ y, half }) => (
        <rect key={y} x={SIZE / 2 - half * CELL - CELL / 2} y={SIZE / 2 + y * CELL - CELL / 2} width={(half * 2 + 1) * CELL} height={CELL} fill={fill} />
      ))}
      {craterFill && (
        <>
          <rect x={SIZE * 0.3} y={SIZE * 0.34} width={CELL * 1.6} height={CELL} fill={craterFill} />
          <rect x={SIZE * 0.58} y={SIZE * 0.52} width={CELL * 2} height={CELL * 1.4} fill={craterFill} />
          <rect x={SIZE * 0.4} y={SIZE * 0.68} width={CELL * 1.2} height={CELL} fill={craterFill} />
        </>
      )}
    </svg>
  );
}

function PixelSun() {
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const d = SIZE * 0.58;
    return { x: SIZE / 2 + Math.cos(a) * d, y: SIZE / 2 + Math.sin(a) * d };
  });
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full" style={{ shapeRendering: "crispEdges" }} aria-hidden>
      {rays.map((p, i) => (
        <rect key={i} x={p.x - CELL * 0.8} y={p.y - CELL * 0.8} width={CELL * 1.6} height={CELL * 1.6} fill="#ffb84d" />
      ))}
      {discRows(R).map(({ y, half }) => (
        <rect key={y} x={SIZE / 2 - half * CELL - CELL / 2} y={SIZE / 2 + y * CELL - CELL / 2} width={(half * 2 + 1) * CELL} height={CELL} fill="#ffd76a" />
      ))}
      {discRows(3).map(({ y, half }) => (
        <rect key={`in-${y}`} x={SIZE / 2 - half * CELL - CELL / 2} y={SIZE / 2 + y * CELL - CELL / 2} width={(half * 2 + 1) * CELL} height={CELL} fill="#ffe29a" />
      ))}
    </svg>
  );
}

export default function Celestial() {
  const [anim, setAnim] = useState(false);
  // Synced from data-theme in the effect below (not read during render:
  // the server can't know the theme, and reading it here would mismatch).
  const [light, setLight] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    // Animate the new orbit on data-theme changes, ignoring the
    // mount-time restore of a saved/system theme (first ~800ms).
    const root = document.documentElement;
    const mountedAt = performance.now();
    const observer = new MutationObserver(() => {
      setLight(root.dataset.theme === "light");
      if (performance.now() - mountedAt > 800) setAnim(true);
    });
    setLight(root.dataset.theme === "light");
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      observer.disconnect();
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const toggle = () => {
    const root = document.documentElement;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("theme-transition");
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => root.classList.remove("theme-transition"), 350);
    }
    if (root.dataset.theme === "light") {
      delete root.dataset.theme;
      localStorage.setItem("nottenz-theme", "dark");
    } else {
      root.dataset.theme = "light";
      localStorage.setItem("nottenz-theme", "light");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  };

  const body = "absolute z-10 cursor-pointer";
  const style = { left: "50%", top: "10%", width: "clamp(80px, 9vw, 118px)", aspectRatio: "1" } as const;
  const label = light ? "Switch to dark mode" : "Switch to light mode";

  return (
    <div className={anim ? "cel-anim" : undefined} style={{ display: "contents" }}>
      <div
        className={`cel-moon ${body}`}
        style={{ ...style, pointerEvents: light ? "none" : "auto" }}
        role="button"
        tabIndex={light ? -1 : 0}
        aria-label={label}
        title={label}
        aria-pressed={light}
        onClick={toggle}
        onKeyDown={onKeyDown}
      >
        <PixelDisc fill="#9fb2c8" craterFill="#8296ae" />
      </div>
      <div
        className={`cel-sun ${body}`}
        style={{ ...style, pointerEvents: light ? "auto" : "none" }}
        role="button"
        tabIndex={light ? 0 : -1}
        aria-label={label}
        title={label}
        aria-pressed={light}
        onClick={toggle}
        onKeyDown={onKeyDown}
      >
        <PixelSun />
      </div>
    </div>
  );
}
