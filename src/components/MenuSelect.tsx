"use client";

import { useState } from "react";

export interface MenuSelectOption {
  value: string;
  label: string;
  /** Optional thumbnail (agent portraits). */
  imageUrl?: string | null;
  /** Generated transparent portrait: render bare, else original icon tile. */
  bareImage?: boolean;
  /** Black-on-transparent glyph (role logos): invert in dark mode via .role-icon. */
  invertible?: boolean;
  /** Optional right-aligned annotation, e.g. a performance score. */
  meta?: string | null;
}

/** The one custom single-select dropdown (px-select trigger + px-menu):
 *  Mode, Season/Act, Agent. Checkmark on the active row. */
export default function MenuSelect({
  ariaLabel,
  value,
  onChange,
  options,
  wrapperClassName = "w-44",
  triggerClassName = "h-[41px]",
}: {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: MenuSelectOption[];
  wrapperClassName?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) ?? options[0];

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
        aria-label={ariaLabel}
        className={`px-select flex ${triggerClassName} w-full items-center justify-between gap-2`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {current?.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={current.imageUrl}
              alt={current.label}
              className={`h-6 w-6 shrink-0 object-contain ${current.bareImage ? "" : "bg-ink"} ${current.invertible ? "role-icon pixelated" : ""}`}
            />
          )}
          <span className="truncate">{current?.label}</span>
        </span>
        <span aria-hidden className="text-zinc-300">▾</span>
      </button>
      {open && (
        <div className="px-menu absolute left-0 z-20 mt-1 max-h-80 w-full overflow-auto" role="listbox" aria-label={ariaLabel}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={value === o.value}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-pixel text-xl hover:bg-ink"
            >
              {o.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={o.imageUrl}
                  alt={o.label}
                  loading="lazy"
                  className={`h-8 w-8 shrink-0 object-contain ${o.bareImage ? "" : "bg-ink"} ${o.invertible ? "role-icon pixelated" : ""}`}
                />
              )}
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.meta && <span className="shrink-0 font-pixel text-base leading-none text-zinc-400">{o.meta}</span>}
              {value === o.value && <span className="text-pix">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
