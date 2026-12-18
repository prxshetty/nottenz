import CompareForm from "@/components/CompareForm";
import ThemeToggle from "@/components/ThemeToggle";

export default function HomePage() {
  return (
    <main className="relative min-h-screen flex flex-col overflow-hidden">
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/bg-night-city.png"
        alt=""
        aria-hidden
        className="pixelated pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center opacity-45"
        style={{
          WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 35%)",
          maskImage: "linear-gradient(to right, transparent 0%, black 35%)",
        }}
      />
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
