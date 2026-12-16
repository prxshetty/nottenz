import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import ComparisonGraph from "@/components/ComparisonGraph";
import Footer from "@/components/Footer";
import HistoryRecorder from "@/components/HistoryRecorder";
import JudgesSection from "@/components/JudgesSection";
import RecentGamesTab from "@/components/RecentGamesTab";
import ResultTabs from "@/components/ResultTabs";
import ShareButton from "@/components/ShareButton";
import WindowSelect from "@/components/WindowSelect";
import OverviewGate from "@/components/OverviewGate";
import ThemeToggle from "@/components/ThemeToggle";
import { comparePlayers, HenrikError, InsufficientMatchesError } from "@/lib/compare";
import { PLAYER_COLORS } from "@/lib/colors";
import { agentPxUrl } from "@/lib/agentPx";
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

const REGION_NAMES: Record<string, string> = {
  na: "NORTH AMERICA",
  eu: "EUROPE",
  ap: "ASIA-PACIFIC",
  br: "BRAZIL",
  kr: "KOREA",
  latam: "LATIN AMERICA",
};

function FormChips({ form, streak }: { form: boolean[]; streak: ScoredPlayer["stats"]["streak"] }) {
  if (!form.length) return null;
  return (
    <div className="mt-4 text-left">
      <div className="flex items-center justify-between">
        <span className="font-pixel text-base sm:text-lg leading-none text-zinc-500">RECENT FORM</span>
        {streak && (
          <span className="font-pixel text-base sm:text-lg leading-none text-zinc-400">
            STREAK <span className={streak.type === "W" ? "text-[#35f2a6]" : "text-valorant"}>{streak.count}{streak.type}</span>
          </span>
        )}
      </div>
      <div className="mt-1.5 flex gap-1">
        {form.map((won, i) => (
          <span
            key={i}
            className={`flex-1 text-center py-0.5 font-pixel text-base sm:text-lg leading-none ${won ? "chip-w" : "chip-l"}`}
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
  colorHex,
  defaultOpen = false,
  showPlaceBadge = true,
}: {
  player: ScoredPlayer;
  place: number;
  /** Border-edge identity colour for this slot (PLAYER_COLORS). */
  colorHex: string;
  defaultOpen?: boolean;
  showPlaceBadge?: boolean;
}) {
  const s = player.stats;
  const r = s.rank;
  const isWinner = place === 1;
  const mainAgent = s.agents[0];
  const pxPath = mainAgent ? agentPxUrl(mainAgent.name) : null;
  const hasPx = pxPath ? existsSync(join(process.cwd(), "public", pxPath)) : false;
  return (
    <details open={defaultOpen} className={`px-card group relative ${isWinner ? "px-card-pix" : ""}`} style={isWinner ? undefined : { borderColor: colorHex }}>
      <summary className="flex cursor-pointer list-none items-center gap-2.5 sm:gap-4 p-2.5 sm:p-4 [&::-webkit-details-marker]:hidden" style={showPlaceBadge ? { paddingLeft: 40 } : undefined}>
        {showPlaceBadge && (
          <div aria-hidden className="absolute inset-y-0 left-0 flex w-6 items-center justify-center" style={{ backgroundColor: colorHex }}>
            <span className="rotate-180 font-display text-[10px] leading-none text-[#101018] [writing-mode:vertical-rl]">#{place}</span>
          </div>
        )}
        {mainAgent?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={hasPx ? pxPath! : mainAgent.imageUrl}
            alt={mainAgent.name}
            title={`Main: ${mainAgent.name}`}
            className={hasPx ? "h-12 w-12 sm:h-24 sm:w-24 shrink-0 object-contain" : "h-12 w-12 sm:h-14 sm:w-14 shrink-0 object-cover object-top bg-ink border-[3px] border-line"}
            loading="lazy"
          />
        ) : (
          <span className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 bg-ink border-[3px] border-line flex items-center justify-center font-pixel text-lg sm:text-xl text-zinc-400">
            {s.riotId.name.slice(0, 2).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1 leading-tight text-left">
          <p className="font-display text-[12px] sm:text-base leading-[1.6] break-words">
            {s.riotId.label}{" "}
            <span className="flagtip relative inline-block align-middle" aria-label={REGION_NAMES[s.region.toLowerCase()] ?? s.region.toUpperCase()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/flags/${s.region.toLowerCase()}.png`} alt="" className="pixelated inline-block h-3 w-4 align-super" loading="lazy" />
              <span className="flagtip-box px-menu pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 px-1.5 py-px font-pixel text-sm leading-tight whitespace-nowrap text-zinc-100">
                {REGION_NAMES[s.region.toLowerCase()] ?? s.region.toUpperCase()}
              </span>
            </span>
          </p>
          <p className="font-pixel text-base sm:text-xl leading-tight break-words text-zinc-400">
            {r?.iconUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.iconUrl} alt={r.tierName} className="mr-1.5 inline-block h-5 w-5 sm:h-6 sm:w-6 object-contain align-[-4px] sm:align-[-6px]" loading="lazy" />
            )}
            {r ? `${r.tierName.toUpperCase()} · ${r.rr} RR · ` : "UNRANKED / UNKNOWN · "}
            LV {s.accountLevel}
            {r?.leaderboardRank ? ` · #${r.leaderboardRank} LB` : ""}
            {r?.lastChange !== undefined && (
              <span className={r.lastChange >= 0 ? "text-zinc-200" : "text-valorant"}> ({signed(r.lastChange, 0)} last)</span>
            )}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2.5 sm:gap-6">
          <div className="flex items-center gap-2.5 sm:gap-4">
            {r?.peakTierName && (
              <div className="flex flex-col items-center" title={`Peak ${r.peakTierName}${r.peakSeasonShort ? ` (${r.peakSeasonShort})` : ""}${r.peakRr !== undefined ? ` · ${r.peakRr} RR` : ""}`}>
                {r.peakIconUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.peakIconUrl} alt={r.peakTierName} className="h-8 w-8 sm:h-12 sm:w-12 object-contain" loading="lazy" />
                )}
                <p className="hidden sm:flex h-6 items-center font-pixel text-lg leading-none whitespace-nowrap text-zinc-100">{r.peakTierName.toUpperCase()}</p>
                <p className="font-pixel text-xs sm:text-sm leading-none text-zinc-500">PEAK</p>
              </div>
            )}
          </div>
          <div className="flex w-fit flex-col items-center text-center">
            <div className="flex h-10 sm:h-12 items-center">
              <p className={`font-display text-lg sm:text-3xl leading-none ${isWinner ? "text-pix" : "text-zinc-200"}`}>{player.score}</p>
            </div>
            <p className="flex h-6 items-center font-pixel text-sm sm:text-lg leading-none whitespace-nowrap text-zinc-500">{s.wins}W · {s.matches}G</p>
            <p className="font-pixel text-xs sm:text-sm leading-none text-zinc-500">SCORE</p>
          </div>
          <span aria-hidden className={`chev font-pixel text-2xl sm:text-3xl leading-none ${isWinner ? "text-pix" : "text-zinc-300"}`}>▸</span>
        </div>
      </summary>

      <div className="border-t-[3px] border-line p-4 pt-3" style={showPlaceBadge ? { paddingLeft: 40 } : undefined}>
        <FormChips form={s.recentForm} streak={s.streak} />
        <dl className="mt-4 space-y-1 text-left font-pixel text-base sm:text-xl text-zinc-400">
          <div className="flex justify-between gap-2"><dt className="text-zinc-500">RECORD</dt><dd className="text-zinc-100">{s.wins}W – {s.losses}L · {fmt(s.winPct)}%</dd></div>
          <div className="flex justify-between"><dt className="text-zinc-500">DMG DIFF</dt><dd className="text-zinc-100">{signed(s.damageDiffPerRound)}/rnd</dd></div>
          <div className="flex justify-between"><dt className="text-zinc-500">K/D/A (TOT)</dt><dd className="text-zinc-100">{s.killsTotal} / {s.deathsTotal} / {s.assistsTotal}</dd></div>
          {r && (r.rankProtectionShields ?? 0) > 0 && (
            <div className="flex justify-between"><dt className="text-zinc-500">RANK SHIELDS</dt><dd className="text-zinc-100">×{r.rankProtectionShields}</dd></div>
          )}
          {r && (r.gamesNeededForRating ?? 0) > 0 && (
            <div className="flex justify-between"><dt className="text-zinc-500">PLACEMENT IN</dt><dd className="text-zinc-100">{r.gamesNeededForRating} games</dd></div>
          )}
          {r && (r.gamesNeededForLeaderboard ?? 0) > 0 && (
            <div className="flex justify-between"><dt className="text-zinc-500">LEADERBOARD IN</dt><dd className="text-zinc-100">{r.gamesNeededForLeaderboard} games</dd></div>
          )}
          {s.bestGame && (
            <div className="flex justify-between gap-2"><dt className="text-zinc-500 shrink-0">BEST GAME</dt><dd className="text-zinc-100 text-right">{s.bestGame.kills} kills · {fmt(s.bestGame.acs)} ACS · {s.bestGame.map} ({s.bestGame.date}) {s.bestGame.won ? "W" : "L"}</dd></div>
          )}
        </dl>

        {s.maps.length > 0 && (
          <div className="mt-4 text-left">
            <p className="font-pixel text-lg leading-none text-pix">TOP MAPS</p>
            <div className="mt-1.5 space-y-1 font-pixel text-xl text-zinc-400">
              {s.maps.slice(0, 3).map((m, i) => (
                <div key={m.name} className="flex justify-between gap-2">
                  <span className={i === 0 ? "text-pix" : undefined}>#{i + 1} {m.name}</span>
                  <span className="text-zinc-100">{m.wins}W · {m.games}G · {fmt(m.winPct)}%</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {r?.seasonal && r.seasonal.length > 0 && (
          <div className="mt-4 text-left">
            <p className="font-pixel text-lg leading-none text-pix">ACT HISTORY</p>
            <div className="mt-1.5 space-y-1 font-pixel text-xl text-zinc-400">
              {[...r.seasonal]
                .sort((a, b) => {
                  const key = (x: string) => {
                    const m = x.match(/e(\d+)a(\d+)/i);
                    return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
                  };
                  return key(a.seasonShort) - key(b.seasonShort);
                })
                .slice(-6)
                .map((se) => {
                  const epAct = se.seasonShort.match(/e(\d+)a(\d+)/i);
                  const code = epAct ? `E${epAct[1].padStart(2, "0")}·A${epAct[2].padStart(2, "0")}` : se.seasonShort.toUpperCase();
                  return (
                    <div key={se.seasonShort} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">{code}</span>
                        {se.iconUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={se.iconUrl} alt={se.endTierName} className="h-5 w-5 object-contain" loading="lazy" />
                        )}
                        <span>{se.endTierName}</span>
                      </span>
                      <span className="text-zinc-100">{se.wins}W/{se.games}G{r.peakTierId != null && se.endTierId === r.peakTierId ? " · PEAK" : ""}</span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </details>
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
        <p className="font-display text-xl sm:text-3xl leading-[1.6]">THOSE AREN&apos;T VALID PLAYERS.</p>
        <p className="mt-4 text-zinc-400 max-w-md">
          Paste a tracker.gg profile URL or a Riot ID like <span className="text-zinc-100 font-semibold">Name#TAG</span> for at least one player (max {MAX_PLAYERS}).
        </p>
        <Link href="/" className="mt-8 px-card hover:border-pix px-5 py-3 font-pixel text-xl tracking-widest">← BACK TO THE EGO CHECK</Link>
      </main>
    );
  }

  let comparison;
  try {
    comparison = await comparePlayers(ids, windowKey);
  } catch (e) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-xl sm:text-3xl leading-[1.6]">COMPARISON DENIED<span className="text-valorant">.</span></p>
        <p className="mt-4 text-zinc-400 max-w-lg">{errorMessage(e)}</p>
        <p className="mt-2 text-zinc-600 text-sm">Tried: {ids.map((i) => i.label).join(" vs ")}</p>
        <Link href="/" className="mt-8 px-card hover:border-pix px-5 py-3 font-pixel text-xl tracking-widest">← TRY AGAIN</Link>
      </main>
    );
  }

  const { players } = comparison;
  const top = players[0];
  const pxDir = join(process.cwd(), "public", "agents-px");
  const pxAgents = existsSync(pxDir)
    ? readdirSync(pxDir).filter((f) => f.endsWith(".png")).map((f) => f.replace(/\.png$/, ""))
    : [];
  // Full act/season list for the Matches filter (same source as Agents tab).
  const seasonMap = new Map<string, { short: string; lastPlayed: string }>();
  for (const p of players) {
    for (const s of p.stats.agentSummaries) {
      for (const se of s.seasons) {
        const cur = seasonMap.get(se.seasonId);
        if (!cur || se.lastPlayed > cur.lastPlayed) seasonMap.set(se.seasonId, { short: se.short, lastPlayed: se.lastPlayed });
      }
    }
  }
  const matchSeasons = [...seasonMap.entries()]
    .map(([id, v]) => ({ id, short: v.short, lastPlayed: v.lastPlayed }))
    .sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed))
    .map(({ id, short }) => ({ id, short }));

  return (
    <main className="min-h-screen">
      <HistoryRecorder
        players={players.map((p) => ({
          label: p.stats.riotId.label,
          image: p.stats.cardSmallUrl ?? p.stats.cardUrl,
        }))}
      />
      <header className="px-6 py-5 max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link href="/" className="font-display text-sm sm:text-base tracking-wide">
          NOTTENZ<span className="text-valorant">.</span>
        </Link>
        <ThemeToggle />
      </header>

      <div className="max-w-6xl mx-auto px-6 pb-16">
        <ResultTabs
          tabs={[
            {
              id: "overview",
              label: "OVERVIEW",
              content: (
                <OverviewGate
                  defaultChartVisible={players.length === 1}
                  chart={<ComparisonGraph players={players} />}
                  matches={
                    <div className="mt-8">
                      <p className="font-display text-sm mb-3">MATCHES</p>
                      <RecentGamesTab
                        pxAgents={pxAgents}
                        seasonOptions={matchSeasons}
                        agentSummaries={players.map((p) => p.stats.agentSummaries)}
                        players={players.map((p, i) => ({
                          label: p.stats.riotId.label,
                          name: p.stats.riotId.name,
                          color: PLAYER_COLORS[i % PLAYER_COLORS.length],
                          games: p.stats.recentGames,
                        }))}
                      />
                    </div>
                  }
                >
                  {/* Sample window lives on Overview (defaults to This Act). */}
                  <div className="mb-4 flex items-center justify-end gap-3">
                    <span className="font-pixel text-lg leading-none text-zinc-500">SAMPLE</span>
                    <WindowSelect
                      value={windowKey}
                      baseParams={(() => {
                        const params = new URLSearchParams();
                        for (const id of ids) params.append("p", id.label);
                        return params.toString();
                      })()}
                    />
                  </div>
                  {/* Profile rows: identity left, score summary right, chevron expands stats. */}
                  <div className="space-y-4">
                    {players.map((p, i) => (
                      <PlayerCard
                        key={`ov-${i}`}
                        player={p}
                        place={i + 1}
                        colorHex={PLAYER_COLORS[i % PLAYER_COLORS.length]}
                        defaultOpen={players.length === 1}
                        showPlaceBadge={players.length > 1}
                      />
                    ))}
                  </div>
                </OverviewGate>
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
        <p className="mt-3 text-center font-pixel text-lg tracking-[0.2em] text-zinc-500">
          SAMPLE: {players.map((p) => `${p.stats.riotId.label} ${p.stats.matches}`).join(" · ")} MATCHES
        </p>

        <div className="mt-10 flex items-center gap-4 justify-center">
          <ShareButton />
          <span className="text-zinc-700">·</span>
          <Link
            href="/"
            className="font-pixel text-xl tracking-[0.2em] text-zinc-300 hover:text-zinc-100 underline underline-offset-4 decoration-zinc-700 hover:decoration-pix transition-colors"
          >
            rematch
          </Link>
        </div>
      </div>
      <Footer />
    </main>
  );
}
