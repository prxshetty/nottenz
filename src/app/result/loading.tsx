export default function ResultLoading() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
      <div className="sprite-loader" aria-hidden />
      <p className="font-display text-2xl sm:text-3xl mt-6 animate-pulse-red">FETCHING THE RECEIPTS…</p>
      <p className="mt-3 text-zinc-500 text-xs tracking-[0.25em]">ONE MOMENT. THIS PART IS ALWAYS AWKWARD.</p>
    </main>
  );
}
