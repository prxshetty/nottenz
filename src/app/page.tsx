import CompareForm from "@/components/CompareForm";

export default function HomePage() {
  return (
    <main className="relative min-h-screen flex flex-col overflow-hidden">
      <section className="relative flex-1 flex flex-col items-center justify-center px-6 py-16 text-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/watermark.webp"
          alt=""
          aria-hidden
          className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover object-[68%_center] opacity-[0.2] sm:left-auto sm:right-0 sm:w-auto sm:object-contain sm:object-right sm:opacity-[0.18]"
          style={{
            WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 45%)",
            maskImage: "linear-gradient(to right, transparent 0%, black 45%)",
          }}
        />
        <div className="relative z-10 flex flex-col items-center">
          <p className="text-valorant font-bold tracking-[0.35em] text-sm mb-4">THE EGO CHECK</p>
          <h1 className="font-display leading-[0.9] text-6xl sm:text-8xl mb-10">
            THINK YOU&apos;RE HIM?
            <br />
            <span className="text-valorant">PROVE IT.</span>
          </h1>
          <CompareForm />
        </div>
      </section>
    </main>
  );
}
