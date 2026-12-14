import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parsePlayerInput, parseWindow } from "./parse.ts";
import { aggregateMatches, selectWindow } from "./aggregate.ts";
import { scorePlayer } from "./score.ts";
import type { StoredMatch } from "./henrik.ts";
import type { RiotId } from "./types.ts";

const id: RiotId = { name: "PROBONer", tag: "MAMA", label: "PROBONer#MAMA" };

function match(started: string, season: string, over: Partial<StoredMatch["stats"]> = {}, teamScore: [number, number] = [13, 7]): StoredMatch {
  return {
    meta: { id: Math.random().toString(), started_at: started, season: { id: season, short: "E26: A6" }, map: { name: "Bind" } },
    stats: {
      character: { name: "Omen" },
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

describe("parseWindow", () => {
  it("defaults to act", () => {
    assert.equal(parseWindow(undefined), "act");
    assert.equal(parseWindow("20"), "20");
    assert.equal(parseWindow("bogus"), "act");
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

  it("act window uses only the latest season", () => {
    const { slice } = selectWindow(matches, "act");
    assert.equal(slice.length, 6);
    const stats = aggregateMatches(id, "na", 500, null, matches, "act");
    assert.equal(stats.matches, 6);
    assert.equal(stats.wins, 5);
  });

  it("last-20 aggregates across seasons and computes rates", () => {
    const stats = aggregateMatches(id, "na", 500, null, matches, "20" as const);
    assert.equal(stats.matches, 10);
    assert.equal(stats.kd, 140 / 155);
    assert.equal(stats.rounds, 200);
    assert.ok(stats.hsPct > 29 && stats.hsPct < 31);
  });

  it("throws on too few matches", () => {
    const few = [match("2026-12-14T00:00:00Z", "s2"), match("2026-12-13T00:00:00Z", "s2")];
    assert.throws(() => aggregateMatches(id, "na", 1, null, few, "act"), /Only 2 stored/);
  });
});

describe("scorePlayer", () => {
  it("orders a stronger player higher and stays in 0-100", () => {
    const base = aggregateMatches(id, "na", 1, null, Array.from({ length: 6 }, (_, i) =>
      match(`2026-12-1${i}T00:00:00Z`, "s2")), "act");
    const weak = scorePlayer({ ...base, acs: 160, kd: 0.8, kda: 1.0, adr: 110, winPct: 40, hsPct: 18 });
    const strong = scorePlayer({ ...base, acs: 280, kd: 1.3, kda: 1.8, adr: 170, winPct: 60, hsPct: 38 });
    assert.ok(strong.score > weak.score);
    assert.ok(weak.score >= 0 && strong.score <= 100);
  });
});
