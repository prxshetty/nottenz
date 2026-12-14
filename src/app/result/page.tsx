import Link from "next/link";
import ShareButton from "@/components/ShareButton";
import { comparePlayers, HenrikError, InsufficientMatchesError } from "@/lib/compare";
import { parsePlayerInput, parseWindow } from "@/lib/parse";
import { verdictHeadline } from "@/lib/roast";
import type { ScoredPlayer } from "@/lib/types";

export const dynamic = "force-dynamic";

function fmt(n: number, digits = 0): string {
  return n.toFixed(digits);
}

function StatBar({ label, a, b, max, format }: { label: string; a: number; b: number; max: number; format: (n: number) => string }) {
  const aw = Math.min(100, (a / max) * 100);
  const bw = Math.min(100, (b / max) * 100);
  const aWins = a >= b;
  return (
    <div className="py-3 border-b border-line last:border-0">
      <div className="flex items-baseline justify-between text-sm">
        <span className={`font-bold tabular-nums ${aWins ? "text-white" : "text-zinc-500"}`}>{format(a)}</span>
        <span className="text-[11px] font-bold tracking-[0.25em] text-zinc-500">{label}</span>
        <span className={`font-bold tabular-nums ${!aWins ? "text-white" : "text-zinc-500"}`}>{format(b)}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <div className="h-2 bg-panel flex justify-end">
          <div className={`h-full ${aWins ? "bg-valorant" : "bg-zinc-600"}`} style={{ width: `${aw}%` }} />
        </div>
        <div className="h-2 bg-panel">
          <div className={`h-full ${!aWins ? "bg-valorant" : "bg-zinc-600"}`} style={{ width: `${bw}%` }} />
        </div>
      </div>
    </div>
  );
}

function PlayerCard({ player, isWinner }: { player: ScoredPlayer; isWinner: boolean }) {
  const s = player.stats;
  return (
    <div className={`border ${isWinner ? "border-valorant" : "border-line"} bg-panel p-5 text-center`}>
      <p className="font-display text-2xl leading-tight break-words">{s.riotId.label}</p>
      <p className="mt-1 text-xs tracking-[0.2em] text-zinc-500">
        {s.rank ? `${s.rank.tierName.toUpperCase()} · ${s.rank.rr} RR` : "UNRANKED / UNKNOWN"} · LVL {s.accountLevel}
      </p>
      {s.topAgent && <p className="text-xs text-zinc-500 mt-0.5">Main: {s.topAgent}</p>}
      <p className={`font-display text-7xl mt-4 ${isWinner ? "text-valorant" : "text-zinc-300"}`}>{player.score}</p>
      <p className="text-[11px] tracking-[0.3em] text-zinc-500 mt-1">{isWinner ? "WINNER" : "SCORE"}</p>
      <div className="mt-4 space-y-1.5 text-left">
        {player.breakdown.map((c) => (
          <div key={c.key} className="flex items-center gap-2 text-[11px]">
            <span className="w-20 text-zinc-500 font-bold tracking-wider">{c.label}</span>
            <div className="flex-1 h-1.5 bg-ink">
              <div className="h-full bg-zinc-400" style={{ width: `${c.value}%` }} />
            </div>
            <span className="w-8 text-right tabular-nums text-zinc-400">{c.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function errorMessage(e: unknown): string {
  if (e instanceof InsufficientMatchesError) {
    return `Not enough stored matches to judge fairly (found ${e.have}, need at least ${e.needed}). Try "Last 50" — or one of these players needs to be fetched by someone once.`;
  }
  if (e instanceof HenrikError) return e.message;
  return "Something went wrong fetching those profiles. Try again in a moment.";
}

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string | string[]; b?: string | string[]; window?: string | string[] }>;
}) {
  const sp = await searchParams;
  const rawA = Array.isArray(sp.a) ? sp.a[0] : sp.a;
  const rawB = Array.isArray(sp.b) ? sp.b[0] : sp.b;
  const windowKey = parseWindow(sp.window);
  const pa = rawA ? parsePlayerInput(rawA) : null;
  const pb = rawB ? parsePlayerInput(rawB) : null;

  if (!pa || !pb) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-4xl sm:text-5xl">THOSE AREN&apos;T VALID PLAYERS.</p>
        <p className="mt-4 text-zinc-400 max-w-md">
          Paste a tracker.gg profile URL or a Riot ID like <span className="text-white font-semibold">Name#TAG</span> for both players.
        </p>
        <Link href="/" className="mt-8 border border-line hover:border-valorant bg-panel px-5 py-3 text-sm font-bold tracking-widest">← BACK TO THE EGO CHECK</Link>
      </main>
    );
  }

  let comparison;
  try {
    comparison = await comparePlayers(pa, pb, windowKey);
  } catch (e) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-4xl sm:text-5xl">COMPARISON DENIED<span className="text-valorant">.</span></p>
        <p className="mt-4 text-zinc-400 max-w-lg">{errorMessage(e)}</p>
        <p className="mt-2 text-zinc-600 text-sm">Tried: {pa.label} vs {pb.label}</p>
        <Link href="/" className="mt-8 border border-line hover:border-valorant bg-panel px-5 py-3 text-sm font-bold tracking-widest">← TRY AGAIN</Link>
      </main>
    );
  }

  const { a, b, winner, roast } = comparison;
  const winnerName = winner === "draw" ? null : (winner === "a" ? a : b).stats.riotId.name;
  const diff = Math.abs(a.score - b.score);
  const s = a.stats;

  return (
    <main className="min-h-screen">
      <header className="px-6 py-5 max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link href="/" className="font-display text-2xl tracking-wide">
          NOTTENZ<span className="text-valorant">.</span>
        </Link>
        <span className="text-[11px] tracking-[0.3em] text-zinc-500">{s.windowLabel.toUpperCase()}</span>
      </header>

      <div className="max-w-4xl mx-auto px-6 pb-20">
        <h1 className="font-display text-center leading-[0.95] text-4xl sm:text-6xl mt-6">
          {verdictHeadline(winnerName, diff)}
        </h1>

        <div className="grid sm:grid-cols-2 gap-4 mt-10">
          <PlayerCard player={a} isWinner={winner === "a"} />
          <PlayerCard player={b} isWinner={winner === "b"} />
        </div>

        <section className="mt-10 border border-line bg-panel/50 px-5 py-2">
          <StatBar label="ACS" a={a.stats.acs} b={b.stats.acs} max={350} format={(n) => fmt(n)} />
          <StatBar label="K/D" a={a.stats.kd} b={b.stats.kd} max={1.6} format={(n) => fmt(n, 2)} />
          <StatBar label="KDA" a={a.stats.kda} b={b.stats.kda} max={2.2} format={(n) => fmt(n, 2)} />
          <StatBar label="ADR" a={a.stats.adr} b={b.stats.adr} max={200} format={(n) => fmt(n)} />
          <StatBar label="WIN %" a={a.stats.winPct} b={b.stats.winPct} max={100} format={(n) => `${fmt(n)}%`} />
          <StatBar label="HEADSHOT %" a={a.stats.hsPct} b={b.stats.hsPct} max={50} format={(n) => `${fmt(n)}%`} />
          <StatBar label="KILLS / MATCH" a={a.stats.killsPerMatch} b={b.stats.killsPerMatch} max={25} format={(n) => fmt(n, 1)} />
        </section>
        <p className="mt-3 text-center text-[11px] tracking-[0.2em] text-zinc-600">
          SAMPLE: {a.stats.matches} MATCHES ({s.windowLabel}) — STATS VIA HENRIKDEV STORED MATCHES
        </p>

        <section className="mt-10 border-l-4 border-valorant bg-panel p-6">
          <p className="text-xs font-bold tracking-[0.3em] text-valorant mb-3">THE VERDICT</p>
          <ul className="space-y-2.5 text-base sm:text-lg leading-relaxed">
            {roast.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>

        <div className="mt-10 flex flex-wrap gap-3 justify-center">
          <ShareButton />
          <Link
            href="/"
            className="border border-line hover:border-valorant bg-panel px-5 py-3 text-sm font-bold tracking-widest transition-colors"
          >
            REMATCH OTHER FRAUDS
          </Link>
        </div>
      </div>
    </main>
  );
}
