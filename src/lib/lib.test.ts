import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseAct, parsePlayerInput, parsePlayers } from "./parse.ts";
import { aggregateMatches, selectAct } from "./aggregate.ts";
import { scorePlayer } from "./score.ts";
import { normalizeRankV1, normalizeRankV3 } from "./henrik.ts";
import { normalizeAgents, resolveAgentImage } from "./agents.ts";
import { halfAverages, indexMatchDetail, indexPerformance, indexScoreboards, matchTags, roundSeries, summarizeRecentGames } from "./recent.ts";
import { agentRole, ROLES, roleIconUrl } from "./roles.ts";
import { normalizeRankIcons } from "./ranks.ts";
import { confidenceFor } from "./score.ts";
import { compareAgent, summarizeByAgent } from "./agentCompare.ts";
import { mergeHistory } from "./history.ts";
import { buildPrompt, JUDGES, parseJudgeOutput, parseWinner, validateJudgePayload } from "./judges.ts";
import type { StoredMatch } from "./henrik.ts";
import type { RiotId } from "./types.ts";

const id: RiotId = { name: "PROBONer", tag: "MAMA", label: "PROBONer#MAMA" };

function match(started: string, season: string, over: Partial<StoredMatch["stats"]> = {}, teamScore: [number, number] = [13, 7], mode = "Competitive"): StoredMatch {
  return {
    meta: { id: Math.random().toString(), started_at: started, season: { id: season, short: "E26: A6" }, map: { name: "Bind" }, mode },
    stats: {
      character: { id: "omen-uuid", name: "Omen" },
      team: "Blue",
      score: 4000, kills: 15, deaths: 15, assists: 5,
      shots: { head: 30, body: 60, leg: 10 },
      damage: { made: 2800, received: 2700 },
      ...over,
    },
    teams: { blue: teamScore[0], red: teamScore[1] },
  };
}

describe("parsePlayerInput", () => {
  it("parses tracker.gg URL with encoded tag", () => {
    const r = parsePlayerInput("https://tracker.gg/valorant/profile/riot/PROBONer%23MAMA/overview?platform=pc&playlist=competitive&season=x");
    assert.equal(r?.label, "PROBONer#MAMA");
  });
  it("parses bare Name#TAG with spaces in name", () => {
    assert.equal(parsePlayerInput("Some Player#1234")?.label, "Some Player#1234");
  });
  it("rejects junk", () => {
    assert.equal(parsePlayerInput(""), null);
    assert.equal(parsePlayerInput("https://example.com/foo"), null);
    assert.equal(parsePlayerInput("nohash"), null);
  });
});

describe("parsePlayers", () => {
  it("reads repeated p= params and preserves order", () => {
    const r = parsePlayers({ p: ["PROBONer%23MAMA", "drippuhh#2176", "junk"] });
    assert.deepEqual(r.map((x) => x.label), ["PROBONer#MAMA", "drippuhh#2176"]);
  });
  it("caps at 5 players", () => {
    const r = parsePlayers({ p: ["A#1111", "B#2222", "C#3333", "D#4444", "E#5555", "F#6666"] });
    assert.equal(r.length, 5);
  });
  it("drops duplicate Riot IDs case-insensitively", () => {
    const r = parsePlayers({ p: ["Ace#1111", "ace#1111", "Bob#2222"] });
    assert.deepEqual(r.map((x) => x.label), ["Ace#1111", "Bob#2222"]);
  });
});

describe("agent roles", () => {
  it("maps agents to their roles case-insensitively", () => {
    assert.equal(agentRole("Jett"), "Duelist");
    assert.equal(agentRole("kay/o"), "Initiator");
    assert.equal(agentRole("Cypher"), "Sentinel");
    assert.equal(agentRole("OMEN"), "Controller");
    assert.equal(agentRole("NotAnAgent"), null);
  });
  it("covers the four roles with icon urls", () => {
    assert.deepEqual([...ROLES], ["Duelist", "Initiator", "Sentinel", "Controller"]);
    assert.equal(roleIconUrl("Duelist"), "/roles/duelist.png");
  });
});

describe("matchTags", () => {
  const me = "me", mate = "mate", e1 = "e1", e2 = "e2", e3 = "e3";
  const kill = (round: number, t: number, killer: string, victim: string) => ({
    round, time_in_round_in_ms: t, killer: { puuid: killer }, victim: { puuid: victim },
  });
  const payload = {
    players: [
      { puuid: me, team_id: "Blue" }, { puuid: mate, team_id: "Blue" },
      { puuid: e1, team_id: "Red" }, { puuid: e2, team_id: "Red" }, { puuid: e3, team_id: "Red" },
    ],
    rounds: [
      { id: 0, winning_team: "Blue" },
      { id: 1, winning_team: "Blue" },
      { id: 2, winning_team: "Blue" },
      { id: 3, winning_team: "Red" },
      { id: 4, winning_team: "Red" },
    ],
    kills: [
      // round 0: triple kill
      kill(0, 1000, me, e1), kill(0, 2000, me, e2), kill(0, 3000, me, e3),
      // round 1: mate dies first (1v2), then I clean up and win
      kill(1, 1000, e1, mate), kill(1, 2000, me, e1), kill(1, 3000, me, e2),
      // round 2: 1v1 clutch (mate trades two enemies first)
      kill(2, 500, mate, e3), kill(2, 1000, mate, e1),
      kill(2, 2000, e2, mate), kill(2, 3000, me, e2),
      // round 3: 1v1 situation but we lose (I die)
      kill(3, 1000, e1, mate), kill(3, 2000, e2, me),
      // round 4: mate trades down to a 1v1, I survive but we lose the round
      kill(4, 500, mate, e3), kill(4, 1000, mate, e1),
      kill(4, 2000, e2, mate),
    ],
  };

  it("counts multi-kills and only won clutches", () => {
    const t = matchTags(payload, me);
    assert.equal(t.triples, 1);
    assert.equal(t.quads, 0);
    assert.equal(t.aces, 0);
    assert.deepEqual(t.clutches, { 1: 1, 3: 1 });
    assert.equal(t.clutchLost1v1, 1);
  });
  it("is defensive on junk", () => {
    const t = matchTags({}, me);
    assert.deepEqual(t, { triples: 0, quads: 0, aces: 0, clutches: {}, clutchLost1v1: 0 });
  });
  it("roundSeries reports kills and outcome per round", () => {
    const series = roundSeries(payload, me);
    assert.equal(series.length, 5);
    assert.deepEqual(series[0], { kills: 3, won: true });
    assert.deepEqual(series[3], { kills: 0, won: false });
  });
});

describe("rank normalizers", () => {
  it("extracts peak/seasonal/leaderboard from MMR v3", () => {
    const rank = normalizeRankV3({
      data: {
        current: {
          tier: { id: 20, name: "Diamond 3" }, rr: 27, elo: 1727, last_change: 17,
          games_needed_for_rating: 0, rank_protection_shields: 2,
          games_needed_for_leaderboard: 120, leaderboard_placement: { rank: 842 },
        },
        peak: { season: { short: "e11a5" }, ranking_schema: "rr", tier: { id: 23, name: "Ascendant 2" }, rr: 88 },
        latest_update: { map: { name: "Bind" }, date: "2026-12-14", last_change: 17 },
        seasonal: [{ season: { short: "e11a5" }, wins: 40, games: 80, end_tier: { id: 22, name: "Ascendant 1" }, end_rr: 50 }],
        lifetime_prestige: { ascendant: { count: 3 }, radiant: { count: 1 } },
      },
    });
    assert.equal(rank?.tierName, "Diamond 3");
    assert.equal(rank?.peakTierName, "Ascendant 2");
    assert.equal(rank?.peakSeasonShort, "e11a5");
    assert.equal(rank?.leaderboardRank, 842);
    assert.equal(rank?.lifetimePrestige, 4);
    assert.equal(rank?.seasonal?.[0].endTierName, "Ascendant 1");
  });
  it("falls back cleanly on garbage", () => {
    assert.equal(normalizeRankV3(null), null);
    assert.equal(normalizeRankV1({}), null);
    assert.equal(normalizeRankV1({ data: { currenttierpatched: "Iron 1", currenttier: 3, ranking_in_tier: 5, elo: 300 } })?.tierId, 3);
  });
});

describe("parseAct", () => {
  it("defaults to latest", () => {
    assert.equal(parseAct(undefined), "latest");
    assert.equal(parseAct(""), "latest");
    assert.equal(parseAct("  "), "latest");
  });
  it("keeps a concrete season id", () => {
    assert.equal(parseAct("season-123"), "season-123");
  });
});

describe("aggregateMatches", () => {
  // 6 matches in the latest season (s2), then 4 older ones (s1).
  const matches = [
    match("2026-12-14T00:00:00Z", "s2"),
    match("2026-12-13T00:00:00Z", "s2", { kills: 5, deaths: 20 }, [7, 13]),
    match("2026-12-12T00:00:00Z", "s2"),
    match("2026-12-11T00:00:00Z", "s2"),
    match("2026-12-10T00:00:00Z", "s2"),
    match("2026-12-09T00:00:00Z", "s2"),
    match("2026-11-01T00:00:00Z", "s1"),
    match("2026-10-01T00:00:00Z", "s1"),
    match("2026-09-01T00:00:00Z", "s1"),
    match("2026-08-01T00:00:00Z", "s1"),
  ];

  it("latest act uses only the latest season", () => {
    const { slice, seasonId } = selectAct(matches, "latest");
    assert.equal(seasonId, "s2");
    assert.equal(slice.length, 6);
    const stats = aggregateMatches(id, "na", 500, null, matches, "latest");
    assert.equal(stats.matches, 6);
    assert.equal(stats.wins, 5);
    assert.equal(stats.actSeasonId, "s2");
    assert.equal(stats.actLabel, "E26: A6");
  });

  it("a specific act aggregates only that season", () => {
    const pool = [
      ...matches,
      match("2026-07-01T00:00:00Z", "s1"),
    ];
    const stats = aggregateMatches(id, "na", 500, null, pool, "s1");
    assert.equal(stats.matches, 5);
    assert.equal(stats.actSeasonId, "s1");
  });

  it("throws when a selected act has too few matches", () => {
    assert.throws(() => aggregateMatches(id, "na", 500, null, matches, "s1"), /Only 4 stored/);
  });

  it("derives agents, maps, form, streak, damage diff and best game", () => {
    const pool = Array.from({ length: 10 }, (_, i) => match(`2026-12-${String(14 - i).padStart(2, "0")}T00:00:00Z`, "s2"));
    pool[1] = match("2026-12-13T00:00:00Z", "s2", { kills: 5, deaths: 20 }, [7, 13]);
    const stats = aggregateMatches(id, "na", 500, null, pool, "latest", { cardUrl: "https://x/card.png" });
    assert.equal(stats.cardUrl, "https://x/card.png");
    assert.equal(stats.agents[0].name, "Omen");
    assert.equal(stats.agents[0].uuid, "omen-uuid");
    assert.equal(stats.agents[0].games, 10);
    assert.equal(stats.agents[0].kills, 140);
    assert.equal(stats.agents[0].deaths, 155);
    assert.equal(stats.agents[0].assists, 50);
    assert.equal(stats.agents[0].combatScore, 40000);
    assert.equal(stats.maps[0].name, "Bind");
    assert.equal(stats.maps[0].games, 10);
    assert.equal(stats.recentForm.length, 10);
    assert.equal(stats.recentForm[0], true);
    assert.deepEqual(stats.streak, { type: "W", count: 1 });
    assert.equal(stats.bestGame?.kills, 15);
    // damage made 2800*10, received 2700*10 over 200 rounds => +5.0/rnd
    assert.equal(stats.damageDiffPerRound, 5);
    assert.equal(stats.losses, stats.matches - stats.wins);
  });

  it("throws on too few matches", () => {
    const few = [match("2026-12-14T00:00:00Z", "s2"), match("2026-12-13T00:00:00Z", "s2")];
    assert.throws(() => aggregateMatches(id, "na", 1, null, few, "latest"), /Only 2 stored/);
  });
});

describe("scorePlayer", () => {
  it("orders a stronger player higher and stays in 0-100", () => {
    const base = aggregateMatches(id, "na", 1, null, Array.from({ length: 6 }, (_, i) =>
      match(`2026-12-1${i}T00:00:00Z`, "s2")), "latest");
    const weak = scorePlayer({ ...base, acs: 160, kd: 0.8, kda: 1.0, adr: 110, winPct: 40, hsPct: 18 });
    const strong = scorePlayer({ ...base, acs: 280, kd: 1.3, kda: 1.8, adr: 170, winPct: 60, hsPct: 38 });
    assert.ok(strong.score > weak.score);
    assert.ok(weak.score >= 0 && strong.score <= 100);
  });
});

describe("sample shrinkage + confidence", () => {
  it("same raw stats: bigger sample scores closer to raw (less shrinkage)", () => {
    const base = aggregateMatches(id, "na", 1, null, Array.from({ length: 6 }, (_, i) =>
      match(`2026-12-1${i}T00:00:00Z`, "s2")), "latest");
    const hot = { acs: 280, kd: 1.3, kda: 1.8, adr: 170, winPct: 60, hsPct: 38 };
    const small = scorePlayer({ ...base, ...hot, matches: 10 });
    const large = scorePlayer({ ...base, ...hot, matches: 200 });
    assert.ok(large.score > small.score, `${large.score} > ${small.score}`);
    assert.equal(small.confidence, "LOW");
    assert.equal(large.confidence, "HIGH");
    assert.equal(confidenceFor(30), "MEDIUM");
    assert.equal(confidenceFor(80), "HIGH");
  });
});

describe("recent games", () => {
  it("caps at 10 newest-first with computed rates and split halves", () => {
    const many = Array.from({ length: 14 }, (_, i) =>
      match(`2026-12-${String(14 - i).padStart(2, "0")}T00:00:00Z`, "s2", { kills: 10 + i, deaths: 10 }, [13, 7]));
    const games = summarizeRecentGames(many, 10);
    assert.equal(games.length, 10);
    assert.equal(games[0].kills, 10); // newest first
    assert.equal(games[0].acs, 200);
    assert.equal(games[0].won, true);
    assert.equal(games[0].roundScore, "13-7");
    const halves = halfAverages(games, "kd");
    // recent5 kills 10..14 (avg12, deaths10) -> 60/50=1.2 ; previous5 kills 15..19 -> 85/50=1.7
    assert.equal(halves.recent, 1.2);
    assert.equal(halves.previous, 1.7);
    assert.equal(summarizeRecentGames([], 10).length, 0);
  });

  it("indexes v4 performance by match id and attaches it", () => {
    const v4 = {
      data: [
        {
          metadata: { match_id: "m1" },
          players: [
            {
              puuid: "me",
              performance: { score: 256.8, ratings: { grade: "merit" } },
              economy: { spent: { average: 2288.4 } },
              ability_casts: { grenade: 15, ability1: 16, ability2: 48, ultimate: 4 },
            },
            { puuid: "other", performance: { score: 100 } },
          ],
          rounds: [{ first_blood: { puuid: "me" } }, { first_blood: { puuid: "other" } }, { first_blood: { puuid: "me" } }],
        },
      ],
    };
    const perf = indexPerformance(v4, "me");
    assert.equal(perf.get("m1")?.perfScore, 256.8);
    assert.equal(perf.get("m1")?.perfGrade, "merit");
    assert.equal(perf.get("m1")?.abilityCasts, 83);
    assert.equal(perf.get("m1")?.firstBloods, 2);
    assert.equal(indexPerformance(null, "me").size, 0);

    const stored = [match("2026-12-14T00:00:00Z", "s2")];
    stored[0].meta.id = "m1";
    const [g] = summarizeRecentGames(stored, 10, perf);
    assert.equal(g.perfScore, 256.8);
    assert.equal(g.hasPerfDetail, true);
    const [plain] = summarizeRecentGames(stored, 10);
    assert.equal(plain.perfScore, null);
    assert.equal(plain.hasPerfDetail, false);
  });

  it("distills one v4 match into per-label perf info plus the scoreboard", () => {
    const raw = {
      metadata: { match_id: "m9", game_length_in_ms: 2400000 },
      players: [
        {
          puuid: "p1",
          name: "Ace",
          tag: "1111",
          team_id: "Blue",
          agent: { id: "a1", name: "Jett" },
          tier: { id: 20 },
          stats: { score: 4000, kills: 20, deaths: 10, assists: 4, damage: { dealt: 3000 } },
          performance: { score: 300 },
          ability_casts: { grenade: 1, ability1: 2, ability2: 3, ultimate: 4 },
        },
        { puuid: "p2", name: "Bob", tag: "2222", team_id: "Red", agent: { name: "Omen" }, stats: { score: 2000, kills: 8, deaths: 16, assists: 2 } },
      ],
      teams: [
        { team_id: "Blue", won: true, rounds: { won: 13, lost: 5 } },
        { team_id: "Red", won: false, rounds: { won: 5, lost: 13 } },
      ],
      rounds: [{ id: 0, winning_team: "Blue", first_blood: { puuid: "p1" } }],
      kills: [],
    };
    const detail = indexMatchDetail(raw);
    assert.equal(detail.perfByLabel["ace#1111"]?.perfScore, 300);
    assert.equal(detail.perfByLabel["ace#1111"]?.abilityCasts, 10);
    assert.equal(detail.perfByLabel["ace#1111"]?.firstBloods, 1);
    assert.equal(detail.perfByLabel["bob#2222"]?.perfScore, null);
    assert.equal(detail.scoreboard?.matchId, "m9");
    assert.equal(detail.scoreboard?.teams[0].won, true);
    // The single-match endpoint wraps the payload in Henrik's { status, data }.
    const wrapped = indexMatchDetail({ status: 200, data: raw });
    assert.equal(wrapped.perfByLabel["ace#1111"]?.perfScore, 300);
    assert.equal(wrapped.scoreboard?.matchId, "m9");
    assert.equal(indexMatchDetail(null).scoreboard, null);
  });
});

describe("rank icons", () => {
  it("uses latest episode dataset and maps tier -> small icon", () => {
    const map = normalizeRankIcons({
      data: [
        { tiers: [{ tier: 20, smallIcon: "old/d20.png" }] },
        { tiers: [{ tier: 20, smallIcon: "new/d20.png", largeIcon: "new/d20L.png" }, { tier: 24, smallIcon: "new/r.png" }] },
      ],
    });
    assert.equal(map.get(20)?.small, "new/d20.png");
    assert.equal(map.get(24)?.small, "new/r.png");
    assert.equal(normalizeRankIcons(null).size, 0);
  });
});

describe("agent images (valorant-api.com)", () => {
  const map = normalizeAgents({
    data: [
      { uuid: "omen-uuid", displayName: "Omen", displayIcon: "https://media.valorant-api.com/agents/omen-uuid/displayicon.png", fullPortrait: null, background: null },
      { uuid: "jett-uuid", displayName: "Jett", displayIcon: null, fullPortrait: "https://media.valorant-api.com/agents/jett-uuid/fullportrait.png" },
      { bogus: true },
    ],
  });
  it("resolves by uuid first, then by name", () => {
    assert.equal(resolveAgentImage(map, "omen-uuid", "Wrong")?.icon?.includes("displayicon"), true);
    assert.equal(resolveAgentImage(map, null, "jett")?.portrait?.includes("fullportrait"), true);
    assert.equal(resolveAgentImage(map, "nope", "Nope"), null);
  });
});

describe("history merge", () => {
  it("puts newest first, de-dupes case-insensitively, caps at 10", () => {
    const existing = [
      { label: "Old#1111", ts: 1 },
      { label: "PROBONer#MAMA", ts: 2 },
    ];
    const merged = mergeHistory(existing, ["proboner#mama", "New#2222"], 999);
    assert.equal(merged[0].label, "proboner#mama");
    assert.equal(merged[1].label, "New#2222");
    assert.equal(merged.filter((e) => e.label.toLowerCase() === "proboner#mama").length, 1);
    const many = mergeHistory([], Array.from({ length: 15 }, (_, i) => `P${i}#${1000 + i}`), 5);
    assert.equal(many.length, 10);
    assert.equal(many[0].label, "P0#1000");
  });

  it("caches card images on entries and refreshes them", () => {
    const withImg = mergeHistory([], [{ label: "Ace#1111", image: "https://x/card.png" }], 7);
    assert.equal(withImg[0].image, "https://x/card.png");
    const refreshed = mergeHistory(withImg, [{ label: "ace#1111", image: "https://x/new.png" }], 8);
    assert.equal(refreshed.length, 1);
    assert.equal(refreshed[0].image, "https://x/new.png");
    const stringsOnly = mergeHistory([], ["NoImg#2222"], 9);
    assert.equal(stringsOnly[0].image, undefined);
  });
});

describe("agent compare", () => {
  const jettComp = [
    match("2026-12-14T00:00:00Z", "s2", { character: { id: "jett-uuid", name: "Jett" }, kills: 20, deaths: 10, assists: 5, score: 5000 }),
    match("2026-12-13T00:00:00Z", "s2", { character: { id: "jett-uuid", name: "Jett" }, kills: 10, deaths: 10, assists: 5, score: 3000 }, [7, 13]),
  ];
  const jettUnrated = [
    match("2026-12-10T00:00:00Z", "s2", { character: { id: "jett-uuid", name: "Jett" }, kills: 5, deaths: 15, assists: 0, score: 1500 }, [13, 7], "Unrated"),
  ];

  it("splits ranked vs other modes and aggregates rates", () => {
    const [jett] = summarizeByAgent([...jettComp, ...jettUnrated]);
    assert.equal(jett.name, "Jett");
    assert.equal(jett.games, 3);
    assert.equal(jett.competitive.games, 2);
    assert.equal(jett.other.games, 1);
    assert.equal(jett.competitive.kd, 1.5); // 30/20
    assert.equal(jett.competitive.acs, 200); // 8000/40 rounds
    assert.equal(jett.competitive.winPct, 50);
  });

  it("verdict picks the stronger agent player, handles never-played", () => {
    const [strong] = summarizeByAgent(jettComp);
    const weak = summarizeByAgent([
      match("2026-12-14T00:00:00Z", "s2", { character: { id: "jett-uuid", name: "Jett" }, kills: 5, deaths: 20, assists: 2, score: 2000 }, [7, 13]),
      match("2026-12-13T00:00:00Z", "s2", { character: { id: "jett-uuid", name: "Jett" }, kills: 5, deaths: 20, assists: 2, score: 2000 }, [7, 13]),
    ])[0];
    assert.equal(compareAgent(strong, weak).winner, 0);
    const [strong3] = summarizeByAgent([...jettComp, ...jettUnrated]);
    assert.equal(compareAgent(strong3, null).winner, 0);
    assert.equal(compareAgent(null, weak).winner, null); // only 2 games — not credible
    assert.equal(compareAgent(null, null).winner, null);
  });
});

describe("indexScoreboards", () => {
  it("groups players by team, winner first, sorted by combat score", () => {
    const boards = indexScoreboards({
      data: [
        {
          metadata: { match_id: "m9" },
          teams: [
            { team_id: "red", won: false, rounds: { won: 7, lost: 13 } },
            { team_id: "blue", won: true, rounds: { won: 13, lost: 7 } },
          ],
          players: [
            { name: "Loser", tag: "1111", team_id: "red", agent: { id: "a1", name: "Jett" }, tier: { id: 20, name: "Diamond 3" }, stats: { score: 3000, kills: 10, deaths: 20, assists: 2 } },
            { name: "Winner", tag: "2222", team_id: "blue", agent: { id: "a2", name: "Omen" }, tier: { id: 24, name: "Radiant" }, performance: { score: 321.4 }, stats: { score: 9000, kills: 25, deaths: 10, assists: 8 } },
            { name: "Mate", tag: "3333", team_id: "blue", agent: { id: "a3", name: "Sage" }, tier: { id: 21, name: "Immortal 1" }, stats: { score: 5000, kills: 12, deaths: 12, assists: 12 } },
          ],
        },
      ],
    });
    const board = boards.get("m9");
    assert.equal(board?.matchId, "m9");
    assert.equal(board?.teams[0].won, true);
    assert.equal(board?.teams[0].players[0].name, "Winner");
    assert.equal(board?.teams[0].players[0].acs, 450); // 9000 / 20 rounds
    assert.equal(board?.teams[0].players[0].tag, "2222");
    assert.equal(board?.teams[0].players[0].perfScore, 321.4);
    assert.equal(board?.teams[1].players[0].name, "Loser");
    assert.equal(indexScoreboards(null).size, 0);
  });
});

describe("judges", () => {
  const players = [
    { label: "Ace#1111", score: 72, acs: 240, kd: 1.12, kda: 1.5, adr: 152, winPct: 56, hsPct: 31, matches: 100, wins: 56, losses: 44 },
    { label: "Bob#2222", score: 48, acs: 198, kd: 0.88, kda: 1.1, adr: 121, winPct: 44, hsPct: 25, matches: 100, wins: 44, losses: 56 },
  ];

  it("parses winner by label or bare name", () => {
    const labels = players.map((p) => p.label);
    assert.equal(parseWinner("Winner: Ace#1111\nblah", labels), "Ace#1111");
    assert.equal(parseWinner("Winner: bob\nblah", labels), "Bob#2222");
    assert.equal(parseWinner("no winner here", labels), null);
  });

  it("parses structured JSON judge output (incl. fenced), falls back to legacy text", () => {
    const labels = players.map((p) => p.label);
    const json = parseJudgeOutput('```json\n{"winner":"Ace#1111","title":"Not even close","body":"Bob got farmed."}\n```', labels);
    assert.equal(json.winner, "Ace#1111");
    assert.equal(json.title, "Not even close");
    assert.equal(json.body, "Bob got farmed.");
    const truncated = parseJudgeOutput('{"winner":"Bob#2222","title":"He got diffed","body":"Bob wins 45 to 41 and it is not close', labels);
    assert.equal(truncated.winner, "Bob#2222");
    assert.equal(truncated.title, "He got diffed");
    assert.match(truncated.body, /Bob wins 45 to 41/);
    const legacy = parseJudgeOutput("Winner: Bob#2222\nBob wins this one.", labels);
    assert.equal(legacy.winner, "Bob#2222");
    assert.equal(legacy.title, null);
    assert.equal(legacy.body, "Bob wins this one.");
  });

  it("validates payloads and rejects junk", () => {
    const ok = validateJudgePayload({ players, windowLabel: "This Act" });
    assert.equal(ok?.players.length, 2);
    assert.equal(validateJudgePayload(null), null);
    assert.equal(validateJudgePayload({ players: [players[0]] })?.players.length, 1); // solo profile is valid
    assert.equal(validateJudgePayload({ players: [] }), null);
    assert.equal(validateJudgePayload({ players: [{ label: "nohash" }, players[1]] }), null);
    assert.equal(validateJudgePayload({ players: Array(6).fill(players[0]) }), null);
  });

  it("builds persona prompts with stats and format constraint", () => {
    const payload = validateJudgePayload({ players, windowLabel: "This Act (e11a6)" })!;
    for (const judge of JUDGES) {
      const { system, user } = buildPrompt(judge, payload);
      assert.ok(system.length > 40, judge.id);
      assert.match(user, /Ace#1111/);
      assert.match(user, /"winner":/);
      assert.match(user, /This Act \(e11a6\)/);
      assert.match(user, /Sample sizes — Ace#1111: 100 matches/);
    }
  });
});
