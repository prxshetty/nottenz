"use client";

import Celestial from "@/components/Celestial";
import CompareForm from "@/components/CompareForm";
import PageBackdrop from "@/components/PageBackdrop";
import Snowfall from "@/components/Snowfall";

export default function HomePage() {
  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", String((e.clientX - r.left) / r.width - 0.5));
    e.currentTarget.style.setProperty("--py", String((e.clientY - r.top) / r.height - 0.5));
  };

  return (
    <main onMouseMove={onMove} className="relative min-h-screen flex flex-col overflow-hidden">
      <PageBackdrop />
      <Celestial />
      <Snowfall />
      <section className="relative flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="relative z-10 flex w-full max-w-2xl flex-col items-center">
          <h1 className="font-display leading-[1.2] text-[18px] sm:text-4xl md:text-5xl mb-3 whitespace-nowrap">
            VALORANT <span className="text-pix">STATS</span>
          </h1>
          <p className="font-pixel text-lg sm:text-xl tracking-[0.18em] text-zinc-400 mb-10">
            Compare players, side by side.
          </p>
          <CompareForm />
        </div>
      </section>
    </main>
  );
}
