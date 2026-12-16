"use client";

import { useEffect, useState } from "react";

/** Light/dark toggle: sets html[data-theme] (see globals.css zinc-ramp
 *  remap) and persists the choice. */
export default function ThemeToggle() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("nottenz-theme");
    if (saved === "light") {
      document.documentElement.dataset.theme = "light";
      setLight(true);
    }
  }, []);

  const toggle = () => {
    const next = !light;
    setLight(next);
    if (next) {
      document.documentElement.dataset.theme = "light";
      localStorage.setItem("nottenz-theme", "light");
    } else {
      delete document.documentElement.dataset.theme;
      localStorage.setItem("nottenz-theme", "dark");
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
      aria-pressed={light}
      className="border-[3px] border-line bg-panel px-3 py-1 font-pixel text-lg leading-none shadow-[3px_3px_0_#101018] hover:border-pix"
    >
      {light ? "☾ DARK" : "☀ LIGHT"}
    </button>
  );
}
