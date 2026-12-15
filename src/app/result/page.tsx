import Link from "next/link";
import AgentCompareTab from "@/components/AgentCompareTab";
import ComparisonGraph from "@/components/ComparisonGraph";
import Footer from "@/components/Footer";
import HistoryRecorder from "@/components/HistoryRecorder";
import JudgesSection from "@/components/JudgesSection";
import RecentGamesTab from "@/components/RecentGamesTab";
import ResultTabs from "@/components/ResultTabs";
import ShareButton from "@/components/ShareButton";
import { comparePlayers, HenrikError, InsufficientMatchesError } from "@/lib/compare";
import { PLAYER_COLORS } from "@/lib/colors";
import { MAX_PLAYERS, parsePlayers, parseWindow } from "@/lib/parse";
import type { ScoredPlayer } from "@/lib/types";

export const dynamic = "force-dynamic";

function fmt(n: number, digits = 0): string {
  return n.toFixed(digits);
}
function signed(n: number, digits = 1): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}`;
}

function errorMessage(e: unknown): string {
  if (e instanceof InsufficientMatchesError) {
    return `Not enough stored matches to judge fairly (found ${e.have}, need at least ${e.needed}). Try "Last 50" — or one of these players needs to be fetched once first.`;
  }
  if (e instanceof HenrikError) return e.message;
  return "Something went wrong fetching those profiles. Try again in a moment.";
}

function FormChips({ form, streak }: { form: boolean[]; streak: ScoredPlayer["stats"]["streak"] }) {
  if (!form.length) return null;
  return (
    <div className="mt-4 text-left">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold tracking-[0.25em] text-zinc-500">RECENT FORM</span>
        {streak && (
          <span className="text-[10px] font-bold tracking-widest text-zinc-400">
            STREAK <span className={streak.type === "W" ? "text-[#35f2a6]" : "text-valorant"}>{streak.count}{streak.type}</span>
          </span>
        )}
      </div>
      <div className="mt-1.5 flex gap-1">
        {form.map((won, i) => (
          <span
            key={i}
            className={`flex-1 text-center py-1 text-[11px] font-bold ${won ? "bg-[#0a2e22] text-[#35f2a6]" : "bg-red-950 text-red-400"}`}
          >
            {won ? "W" : "L"}
          </span>
        ))}
      </div>
    </div>
  );
}

function PlayerCard({
  player,
  place,
  detailed = false,
  showPlaceBadge = true,
}: {
  player: ScoredPlayer;
  place: number;
  detailed?: boolean;
  showPlaceBadge?: boolean;
}) {
  const s = player.stats;
  const r = s.rank;
  const isWinner = place === 1;
  return (
    <div className={`border ${isWinner ? "border-valorant" : "border-line"} bg-panel overflow-hidden`}>
      <div className="relative">
        {s.cardUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.cardUrl} alt="" className="h-24 w-full object-cover opacity-90" loading="lazy" />
        ) : (
          <div className="h-6 bg-ink" />
        )}
        {s.cardUrl && showPlaceBadge && (
          <span
            className={`font-display absolute bottom-1.5 right-3 text-3xl leading-none ${isWinner ? "text-valorant" : "text-zinc-200"}`}
            style={{ textShadow: "0 2px 10px rgba(0,0,0,0.85)" }}
          >
            #{place}
          </span>
        )}
      </div>
      <div className="p-5">
        <div className="flex items-end justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              {s.agents[0]?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={s.agents[0].imageUrl}
                  alt={s.agents[0].name}
                  title={`Main: ${s.agents[0].name}`}
                  className="h-14 w-14 shrink-0 rounded-full object-cover bg-ink border border-line"
                  loading="lazy"
                />
              ) : (
                <span className="h-14 w-14 shrink-0 rounded-full bg-ink border border-line flex items-center justify-center font-display text-lg text-zinc-400">
                  {s.riotId.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <p className="font-display text-xl sm:text-2xl leading-tight break-words text-left">{s.riotId.label}</p>
          </div>
          <div className="flex items-start gap-3 sm:gap-4 shrink-0 pt-0.5">
            {r?.iconUrl && (
              <div className="text-center" title={`${r.tierName} · ${r.rr} RR`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.iconUrl} alt={r.tierName} className="mx-auto h-11 w-11 sm:h-14 sm:w-14" loading="lazy" />
                <p className="mt-0.5 text-[9px] font-bold tracking-widest text-zinc-500">CURRENT</p>
              </div>
            )}
            {r?.peakIconUrl && r.peakTierName && (
              <div
                className="text-center opacity-75"
                title={`Peak ${r.peakTierName}${r.peakSeasonShort ? ` (${r.peakSeasonShort})` : ""}${r.peakRr !== undefined ? ` · ${r.peakRr} RR` : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.peakIconUrl} alt={r.peakTierName} className="mx-auto h-10 w-10 sm:h-12 sm:w-12" loading="lazy" />
                <p className="mt-0.5 text-[9px] font-bold tracking-widest text-zinc-500">PEAK</p>
              </div>
            )}
            {!r?.iconUrl && r && (
              <span className="hidden sm:block text-[11px] font-bold text-zinc-400 pt-2">
                {r.tierName.toUpperCase()} · {r.rr} RR
              </span>
            )}
          </div>
        </div>
        <p className="mt-1.5 text-[11px] tracking-widest text-zinc-500 text-left">
          {!r && "UNRANKED / UNKNOWN · "}
          LVL {s.accountLevel} · {s.region.toUpperCase()}
          {r?.lastChange !== undefined && (
            <span className={r.lastChange >= 0 ? "text-zinc-200" : "text-valorant"}> ({signed(r.lastChange, 0)} last)</span>
          )}
          {r?.leaderboardRank ? ` · #${r.leaderboardRank} LEADERBOARD` : ""}
        </p>

        <div className="mt-4 flex items-end gap-6 sm:gap-8 text-left">
          <div>
            <p className={`font-display text-6xl sm:text-7xl leading-none ${isWinner ? "text-valorant" : "text-zinc-300"}`}>{player.score}</p>
            <p className="mt-1.5 text-[10px] font-bold tracking-[0.3em] text-zinc-500">SCORE</p>
          </div>
          <div>
            <p className="font-display text-4xl sm:text-5xl leading-none text-zinc-200">{r?.lifetimePrestige ?? "—"}</p>
            <p className="mt-1.5 text-[10px] font-bold tracking-[0.3em] text-zinc-500">ACT WINS</p>
          </div>
          <div>
            <p className="font-display text-4xl sm:text-5xl leading-none text-zinc-200">{s.accountLevel}</p>
            <p className="mt-1.5 text-[10px] font-bold tracking-[0.3em] text-zinc-500">LEVEL</p>
          </div>
        </div>

        {detailed && (
          <div className="mt-4 space-y-1.5">
            {player.breakdown.map((c) => (
              <div key={c.key} className="flex items-center gap-2 text-[11px]">
                <span className="w-20 shrink-0 text-zinc-500 font-bold tracking-wider">{c.label}</span>
                <div className="flex-1 h-1.5 bg-ink">
                  <div className="h-full bg-zinc-400" style={{ width: `${c.value}%` }} />
                </div>
                <span className="w-12 text-right tabular-nums text-zinc-400">
                  {c.value}<span className="text-zinc-600">/100</span>
                </span>
              </div>
            ))}
          </div>
        )}

        <FormChips form={s.recentForm} streak={s.streak} />

        {detailed && (
          <>
        <dl className="mt-4 space-y-1 text-left text-xs text-zinc-400">
          <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">RECORD</dt><dd className="text-zinc-200 font-semibold">{s.wins}W – {s.losses}L · {fmt(s.winPct)}%</dd></div>
          <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">DMG DIFF</dt><dd className="text-zinc-200 font-semibold">{signed(s.damageDiffPerRound)}/rnd</dd></div>
          <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">K / D / A (TOT)</dt><dd className="text-zinc-200 font-semibold">{s.killsTotal} / {s.deathsTotal} / {s.assistsTotal}</dd></div>
          {r && (r.rankProtectionShields ?? 0) > 0 && (
            <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">RANK SHIELDS</dt><dd className="text-zinc-200 font-semibold">×{r.rankProtectionShields}</dd></div>
          )}
          {r && (r.gamesNeededForRating ?? 0) > 0 && (
            <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">PLACEMENT IN</dt><dd className="text-zinc-200 font-semibold">{r.gamesNeededForRating} games</dd></div>
          )}
          {r && (r.gamesNeededForLeaderboard ?? 0) > 0 && (
            <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">LEADERBOARD IN</dt><dd className="text-zinc-200 font-semibold">{r.gamesNeededForLeaderboard} games</dd></div>
          )}
          {r?.latestMap && (
            <div className="flex justify-between"><dt className="tracking-widest text-zinc-500">LAST RANKED</dt><dd className="text-zinc-200 font-semibold">{r.latestMap}{r.latestDate ? ` · ${r.latestDate.slice(0, 10)}` : ""}</dd></div>
          )}
          {s.bestGame && (
            <div className="flex justify-between gap-2"><dt className="tracking-widest text-zinc-500 shrink-0">BEST GAME</dt><dd className="text-zinc-200 font-semibold text-right">{s.bestGame.kills} kills · {fmt(s.bestGame.acs)} ACS · {s.bestGame.map} ({s.bestGame.date}) {s.bestGame.won ? "W" : "L"}</dd></div>
          )}
        </dl>

        {s.agents.length > 0 && (
          <div className="mt-4 text-left">
            <p className="text-[10px] font-bold tracking-[0.25em] text-zinc-500">TOP AGENTS</p>
            <ul className="mt-1.5 space-y-1 text-xs">
              {s.agents.map((a) => (
                <li key={a.name} className="flex justify-between items-center gap-2">
                  <span className="flex items-center gap-2 text-zinc-200 font-semibold">
                    {a.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.imageUrl} alt="" className="h-6 w-6 rounded-full object-cover bg-ink" loading="lazy" />
                    )}
                    {a.name}
                  </span>
                  <span className="text-zinc-500 tabular-nums">{a.games}g · {fmt(a.winPct)}% · {fmt(a.acs)} ACS · {fmt(a.kd, 2)} KD</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {s.maps.length > 0 && (
          <div className="mt-4 text-left">
            <p className="text-[10px] font-bold tracking-[0.25em] text-zinc-500">MAPS</p>
            <ul className="mt-1.5 space-y-1 text-xs">
              {s.maps.slice(0, 5).map((m) => (
                <li key={m.name} className="flex justify-between gap-2">
                  <span className="text-zinc-200 font-semibold">{m.name}</span>
                  <span className="text-zinc-500 tabular-nums">{m.games}g · {m.wins}W · {fmt(m.winPct)}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {r?.seasonal && r.seasonal.length > 0 && (
          <div className="mt-4 text-left">
            <p className="text-[10px] font-bold tracking-[0.25em] text-zinc-500">ACT HISTORY</p>
            <ul className="mt-1.5 space-y-1 text-xs">
              {r.seasonal.slice(0, 4).map((se) => (
                <li key={se.seasonShort} className="flex justify-between gap-2">
                  <span className="text-zinc-500 uppercase">{se.seasonShort}</span>
                  <span className="text-zinc-300 font-semibold">{se.endTierName} · {se.wins}W/{se.games}G</span>
                </li>
              ))}
            </ul>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

interface RowDef {
  label: string;
  get: (p: ScoredPlayer) => number;
  format: (n: number) => string;
  lowerIsBetter?: boolean;
  highlight?: boolean;
}

const ROWS: RowDef[] = [
  { label: "ACS", get: (p) => p.stats.acs, format: (n) => fmt(n) },
  { label: "K/D", get: (p) => p.stats.kd, format: (n) => fmt(n, 2) },
  { label: "KDA", get: (p) => p.stats.kda, format: (n) => fmt(n, 2) },
  { label: "ADR", get: (p) => p.stats.adr, format: (n) => fmt(n) },
  { label: "WIN %", get: (p) => p.stats.winPct, format: (n) => `${fmt(n)}%` },
  { label: "HEADSHOT %", get: (p) => p.stats.hsPct, format: (n) => `${fmt(n)}%` },
  { label: "BODY %", get: (p) => p.stats.bodyPct, format: (n) => `${fmt(n)}%` },
  { label: "DMG DIFF / RND", get: (p) => p.stats.damageDiffPerRound, format: (n) => signed(n) },
  { label: "DMG TAKEN / RND", get: (p) => p.stats.damageTakenPerRound, format: (n) => fmt(n), lowerIsBetter: true },
  { label: "KILLS / MATCH", get: (p) => p.stats.killsPerMatch, format: (n) => fmt(n, 1) },
  { label: "DEATHS / MATCH", get: (p) => p.stats.deathsPerMatch, format: (n) => fmt(n, 1), lowerIsBetter: true },
  { label: "ASSISTS / MATCH", get: (p) => p.stats.assistsPerMatch, format: (n) => fmt(n, 1) },
  { label: "ROUNDS", get: (p) => p.stats.rounds, format: (n) => fmt(n), highlight: false },
];

function StatTable({ players }: { players: ScoredPlayer[] }) {
  return (
    <div className="overflow-x-auto border border-line bg-panel/50">
      <table className="w-full min-w-[540px] text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className="px-4 py-3 text-left text-[11px] font-bold tracking-[0.25em] text-zinc-500">METRIC</th>
            {players.map((p, i) => (
              <th key={i} className="px-4 py-3 text-right font-display text-base whitespace-nowrap">
                {p.stats.riotId.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            const values = players.map((p) => row.get(p));
            const best = row.lowerIsBetter ? Math.min(...values) : Math.max(...values);
            return (
              <tr key={row.label} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-2.5 text-[11px] font-bold tracking-[0.2em] text-zinc-500 whitespace-nowrap">{row.label}</td>
                {players.map((p, i) => {
                  const v = values[i];
                  const isBest = row.highlight !== false && v === best && values.some((x) => x !== best);
                  return (
                    <td key={i} className={`px-4 py-2.5 text-right tabular-nums whitespace-nowrap ${isBest ? "text-valorant font-bold" : "text-zinc-300"}`}>
                      {row.format(v)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string | string[]; a?: string | string[]; b?: string | string[]; window?: string | string[] }>;
}) {
  const sp = await searchParams;
  const windowKey = parseWindow(sp.window);
  const ids = parsePlayers(sp);

  if (ids.length < 1) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-4xl sm:text-5xl">THOSE AREN&apos;T VALID PLAYERS.</p>
        <p className="mt-4 text-zinc-400 max-w-md">
          Paste a tracker.gg profile URL or a Riot ID like <span className="text-white font-semibold">Name#TAG</span> for at least one player (max {MAX_PLAYERS}).
        </p>
        <Link href="/" className="mt-8 border border-line hover:border-valorant bg-panel px-5 py-3 text-sm font-bold tracking-widest">← BACK TO THE EGO CHECK</Link>
      </main>
    );
  }

  let comparison;
  try {
    comparison = await comparePlayers(ids, windowKey);
  } catch (e) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-4xl sm:text-5xl">COMPARISON DENIED<span className="text-valorant">.</span></p>
        <p className="mt-4 text-zinc-400 max-w-lg">{errorMessage(e)}</p>
        <p className="mt-2 text-zinc-600 text-sm">Tried: {ids.map((i) => i.label).join(" vs ")}</p>
        <Link href="/" className="mt-8 border border-line hover:border-valorant bg-panel px-5 py-3 text-sm font-bold tracking-widest">← TRY AGAIN</Link>
      </main>
    );
  }

  const { players } = comparison;
  const top = players[0];

  return (
    <main className="min-h-screen">
      <HistoryRecorder
        players={players.map((p) => ({
          label: p.stats.riotId.label,
          image: p.stats.cardSmallUrl ?? p.stats.cardUrl,
        }))}
      />
      <header className="px-6 py-5 max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link href="/" className="font-display text-2xl tracking-wide">
          NOTTENZ<span className="text-valorant">.</span>
        </Link>
        <span className="text-[10px] sm:text-[11px] tracking-[0.3em] text-zinc-500 truncate pl-4">{top.stats.windowLabel.toUpperCase()}</span>
      </header>

      <div className="max-w-6xl mx-auto px-6 pb-16">
        <ResultTabs
          tabs={[
            {
              id: "overview",
              label: "OVERVIEW",
              content: (
                <>
                  <div
                    className={
                      players.length === 1
                        ? "grid gap-4 w-full max-w-xl mx-auto"
                        : `grid gap-4 sm:grid-cols-2 ${players.length > 2 ? "lg:grid-cols-3" : ""}`
                    }
                  >
                    {players.map((p, i) => (
                      <PlayerCard key={`ov-${i}`} player={p} place={i + 1} showPlaceBadge={players.length > 1} />
                    ))}
                  </div>
                  <div className="mt-6">
                    <ComparisonGraph players={players} />
                  </div>
                </>
              ),
            },
            {
              id: "details",
              label: "DETAILS",
              content: (
                <>
                  <div
                    className={
                      players.length === 1
                        ? "grid gap-4 w-full max-w-xl mx-auto"
                        : `grid gap-4 sm:grid-cols-2 ${players.length > 2 ? "lg:grid-cols-3" : ""}`
                    }
                  >
                    {players.map((p, i) => (
                      <PlayerCard key={`dt-${i}`} player={p} place={i + 1} detailed showPlaceBadge={players.length > 1} />
                    ))}
                  </div>
                  <div className="mt-6">
                    <StatTable players={players} />
                  </div>
                </>
              ),
            },
            {
              id: "agents",
              label: "AGENTS",
              content: (
                <AgentCompareTab
                  players={players.map((p, i) => ({
                    label: p.stats.riotId.label,
                    name: p.stats.riotId.name,
                    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
                    summaries: p.stats.agentSummaries,
                  }))}
                />
              ),
            },
            {
              id: "games",
              label: "LAST 10",
              content: (
                <RecentGamesTab
                  players={players.map((p, i) => ({
                    label: p.stats.riotId.label,
                    name: p.stats.riotId.name,
                    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
                    games: p.stats.recentGames,
                  }))}
                />
              ),
            },
            {
              id: "judges",
              label: "JUDGES",
              content: (
                <JudgesSection
                  payload={{
                    windowLabel: top.stats.windowLabel,
                    players: players.map((p) => ({
                      label: p.stats.riotId.label,
                      score: p.score,
                      rankTier: p.stats.rank?.tierName ?? null,
                      rr: p.stats.rank?.rr ?? null,
                      peak: p.stats.rank?.peakTierName ?? null,
                      acs: p.stats.acs,
                      kd: p.stats.kd,
                      kda: p.stats.kda,
                      adr: p.stats.adr,
                      winPct: p.stats.winPct,
                      hsPct: p.stats.hsPct,
                      matches: p.stats.matches,
                      wins: p.stats.wins,
                      losses: p.stats.losses,
                      topAgent: p.stats.topAgent,
                      streak: p.stats.streak ? `${p.stats.streak.count}${p.stats.streak.type}` : null,
                    })),
                  }}
                />
              ),
            },
          ]}
        />
        <p className="mt-3 text-center text-[11px] tracking-[0.2em] text-zinc-600">
          SAMPLE: {players.map((p) => `${p.stats.riotId.label} ${p.stats.matches}`).join(" · ")} MATCHES
        </p>

        <div className="mt-10 flex items-center gap-4 justify-center">
          <ShareButton />
          <span className="text-zinc-700">·</span>
          <Link
            href="/"
            className="text-sm font-bold tracking-[0.2em] text-zinc-400 hover:text-white underline underline-offset-4 decoration-zinc-700 hover:decoration-valorant transition-colors"
          >
            rematch
          </Link>
        </div>
      </div>
      <Footer />
    </main>
  );
}
