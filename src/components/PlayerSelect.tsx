"use client";

import { useState } from "react";

export interface PlayerSelectPlayer {
  label: string;
  color: string;
}

/** Player-isolation dropdown with checkmarks, shared by the comparison
 *  chart and the matches section. Empty `isolated` set = everyone shown. */
export default function PlayerSelect({
  players,
  isolated,
  onToggle,
  onAll,
  wrapperClassName = "w-52",
}: {
  players: PlayerSelectPlayer[];
  isolated: ReadonlySet<number>;
  onToggle: (i: number) => void;
  onAll: () => void;
  wrapperClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const summary =
    isolated.size === 0
      ? "ALL PLAYERS"
      : isolated.size === 1
        ? players[[...isolated][0]].label.toUpperCase()
        : `${isolated.size} PLAYERS`;

  return (
    <div
      className={`relative ${wrapperClassName}`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Players shown"
        className="px-select flex h-[41px] w-full items-center justify-between"
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden className="text-zinc-300">▾</span>
      </button>
      {open && (
        <div className="px-menu absolute left-0 z-20 mt-1 w-full" role="listbox" aria-label="Players">
          <button
            type="button"
            role="option"
            aria-selected={isolated.size === 0}
            onClick={() => {
              onAll();
              setOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-2 text-left font-pixel text-xl hover:bg-ink"
          >
            <span>ALL PLAYERS</span>
            {isolated.size === 0 && <span className="text-pix">✓</span>}
          </button>
          {players.map((p, i) => (
            <button
              key={i}
              type="button"
              role="option"
              aria-selected={isolated.has(i)}
              onClick={() => onToggle(i)}
              className="flex w-full items-center justify-between px-3 py-2 text-left font-pixel text-xl hover:bg-ink"
            >
              <span className="truncate" style={{ color: p.color }}>
                {p.label}
              </span>
              {isolated.has(i) && <span className="text-pix">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
