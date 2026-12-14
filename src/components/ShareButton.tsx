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
      className="border border-line hover:border-valorant bg-panel px-5 py-3 text-sm font-bold tracking-widest transition-colors"
    >
      {copied ? "LINK COPIED ✓" : "SHARE THIS CONFRONTATION"}
    </button>
  );
}
