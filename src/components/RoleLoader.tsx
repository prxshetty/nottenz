"use client";

import { useEffect, useState } from "react";

const ROLES = [
  { src: "/roles/duelist.png", label: "Duelist" },
  { src: "/roles/initiator.png", label: "Initiator" },
  { src: "/roles/sentinel.png", label: "Sentinel" },
  { src: "/roles/controller.png", label: "Controller" },
];

/** Loading indicator: cycles the four role glyphs (static row when the
 *  user prefers reduced motion). Decorative — text alongside carries it. */
export default function RoleLoader({ size = 40 }: { size?: number }) {
  const [reduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setI((v) => (v + 1) % ROLES.length), 650);
    return () => clearInterval(id);
  }, [reduced]);

  if (reduced) {
    return (
      <span className="flex items-center gap-1.5" aria-hidden>
        {ROLES.map((r) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={r.label} src={r.src} alt="" className="role-icon pixelated h-6 w-6 opacity-70" loading="lazy" />
        ))}
      </span>
    );
  }

  const role = ROLES[i];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={role.label}
      src={role.src}
      alt=""
      aria-hidden
      className="role-loader-icon role-icon pixelated shrink-0"
      style={{ width: size, height: size }}
      loading="lazy"
    />
  );
}
