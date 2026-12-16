"use client";

import { useState } from "react";

export default function ShareButton() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      onClick={copy}
      className="font-pixel text-xl tracking-[0.2em] text-zinc-300 hover:text-zinc-100 underline underline-offset-4 decoration-zinc-700 hover:decoration-pix transition-colors"
    >
      {copied ? "link copied ✓" : "share"}
    </button>
  );
}
