import CompareForm from "@/components/CompareForm";

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col">
      <header className="px-6 py-5 flex items-center justify-between max-w-6xl w-full mx-auto">
        <span className="font-display text-2xl tracking-wide">
          NOTTENZ<span className="text-valorant">.</span>
        </span>
        <span className="text-[11px] tracking-[0.3em] text-zinc-500">VALORANT STAT CHECKER</span>
      </header>

      <section className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-valorant font-bold tracking-[0.35em] text-sm mb-4">THE EGO CHECK</p>
        <h1 className="font-display leading-[0.9] text-6xl sm:text-8xl">
          THINK YOU&apos;RE HIM?
          <br />
          <span className="text-valorant">PROVE IT.</span>
        </h1>
        <p className="mt-5 text-zinc-400 max-w-md">
          Compare your Valorant stats. Find out who&apos;s actually carrying — then get cooked by the verdict.
        </p>

        <div className="mt-10 w-full flex justify-center">
          <CompareForm />
        </div>
      </section>
    </main>
  );
}
