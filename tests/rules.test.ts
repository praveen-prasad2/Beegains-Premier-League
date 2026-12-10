import { describe, expect, it } from "vitest";
import { bowlingStatus, chaseInfo, isFreeHit, thisOver, validateBall } from "@/lib/scoring";
import { battingPoints, bowlingPoints, computePlayerStats } from "@/lib/ratings";
import type { BallEvent, Innings, Match } from "@/types";

let n = 0;
const ball = (over: Partial<BallEvent> = {}): BallEvent => ({
  id: `e${n++}`, batter: "A", nonStriker: "B", bowler: "X", runs: 0, extra: null, extraRuns: 0, wicket: null, at: 0, ...over,
});
const inn = (events: BallEvent[]): Innings => ({ battingTeamId: "t1", bowlingTeamId: "t2", events, closed: false });
const rules = { oversPerInnings: 6, maxOversPerBowler: 2 };
const over = (bowler: string) => Array.from({ length: 6 }, () => ball({ bowler }));
const next = (o: Partial<BallEvent> = {}) => ({ batter: "A", nonStriker: "B", bowler: "Y", runs: 0, extra: null, extraRuns: 0, wicket: null, ...o });

describe("bowling laws", () => {
  it("no bowler bowls consecutive overs", () => {
    expect(validateBall(rules, inn(over("X")), next({ bowler: "X" }))).toMatch(/two overs in a row/);
    expect(validateBall(rules, inn(over("X")), next({ bowler: "Y" }))).toBeNull();
  });

  it("the same bowler finishes the over", () => {
    expect(validateBall(rules, inn([ball({ bowler: "X" })]), next({ bowler: "Y" }))).toMatch(/must finish it/);
  });

  it("a wide doesn't count as one of the six balls", () => {
    const events = [...Array.from({ length: 5 }, () => ball({ bowler: "X" })), ball({ bowler: "X", extra: "wd", extraRuns: 1 })];
    expect(bowlingStatus(inn(events), 2).mustBowl).toBe("X");
  });

  it("max 2 overs per bowler in a 6-over game", () => {
    const events = [...over("X"), ...over("Y"), ...over("X"), ...over("Y")];
    expect(validateBall(rules, inn(events), next({ bowler: "X" }))).toMatch(/maximum 2 overs/);
    expect(validateBall(rules, inn(events), next({ bowler: "Z" }))).toBeNull();
  });

  it("stops after 6 overs or 8 wickets", () => {
    const sixOvers = [...over("X"), ...over("Y"), ...over("Z"), ...over("X"), ...over("Y"), ...over("Z")];
    expect(validateBall(rules, inn(sixOvers), next({ bowler: "W" }))).toMatch(/All overs/);
    const eight = Array.from({ length: 8 }, (_, i) => ball({ batter: `P${i}`, wicket: { kind: "bowled", playerOut: `P${i}` } }));
    expect(validateBall(rules, inn(eight), next({ batter: "Q", bowler: "Y" }))).toMatch(/all out/);
  });
});

describe("dismissal laws", () => {
  const bowled = { kind: "bowled" as const, playerOut: "A" };
  it("free hit after a no-ball: only run out", () => {
    const events = [ball({ extra: "nb", extraRuns: 1 })];
    expect(isFreeHit(events)).toBe(true);
    expect(validateBall(rules, inn(events), next({ bowler: "X", wicket: bowled }))).toMatch(/Free hit/);
    expect(validateBall(rules, inn(events), next({ bowler: "X", wicket: { kind: "run out", playerOut: "B" } }))).toBeNull();
  });

  it("free hit carries over a wide, ends after a fair ball", () => {
    expect(isFreeHit([ball({ extra: "nb", extraRuns: 1 }), ball({ extra: "wd", extraRuns: 1 })])).toBe(true);
    expect(isFreeHit([ball({ extra: "nb", extraRuns: 1 }), ball()])).toBe(false);
  });

  it("limits dismissals on extras", () => {
    expect(validateBall(rules, inn([]), next({ extra: "wd", extraRuns: 1, wicket: bowled }))).toMatch(/Off a wide/);
    expect(validateBall(rules, inn([]), next({ extra: "wd", extraRuns: 1, wicket: { kind: "stumped", playerOut: "A" } }))).toBeNull();
    expect(validateBall(rules, inn([]), next({ extra: "nb", extraRuns: 1, wicket: { kind: "caught", playerOut: "A" } }))).toMatch(/no-ball/);
    expect(validateBall(rules, inn([]), next({ extra: "lb", extraRuns: 1, wicket: { kind: "lbw", playerOut: "A" } }))).toMatch(/leg-bye/);
  });

  it("only the striker can be bowled; out batters can't bat", () => {
    expect(validateBall(rules, inn([]), next({ wicket: { kind: "bowled", playerOut: "B" } }))).toMatch(/Only the striker/);
    const events = [ball({ wicket: { kind: "bowled", playerOut: "A" } })];
    expect(validateBall(rules, inn(events), next({ bowler: "X" }))).toMatch(/already out/);
  });
});

describe("live helpers", () => {
  it("chase target and required rate", () => {
    const m = {
      oversPerInnings: 6,
      innings: [inn([ball({ runs: 6 }), ball({ runs: 4 })]), inn([ball({ runs: 1 })])],
    } as unknown as Match;
    expect(chaseInfo(m)).toMatchObject({ target: 11, need: 10, ballsLeft: 35 });
  });

  it("this over shows the balls of the current (or just finished) over", () => {
    expect(thisOver(inn([ball({ runs: 1 }), ball({ extra: "wd", extraRuns: 1 }), ball({ runs: 4 })]))).toEqual(["1", "wd", "4"]);
    expect(thisOver(inn(over("X")))).toHaveLength(6);
  });
});

describe("ratings", () => {
  it("batting points include boundaries, milestones and strike rate", () => {
    // 26 off 12: 26 + 2 fours + 2*2 sixes + 8 (25+) + 6 (SR 216) = 46
    expect(battingPoints(26, 12, 2, 2, false)).toBe(46);
    expect(battingPoints(0, 3, 0, 0, true)).toBe(-2);
  });

  it("bowling points include wickets, hauls and economy", () => {
    // 3 wkts, 1 bowled, 12 balls, 10 runs (econ 5): 75 + 8 + 16 + 6 = 105
    expect(bowlingPoints(3, 1, 0, 12, 10)).toBe(105);
  });

  it("aggregates stats and fielding across matches", () => {
    const m = {
      innings: [inn([ball({ runs: 4 }), ball({ wicket: { kind: "caught", playerOut: "A", fielder: "F" } })])],
    } as unknown as Match;
    const stats = computePlayerStats([m]);
    const a = stats.find((s) => s.name === "A")!;
    expect(a).toMatchObject({ runs: 4, balls: 2, fours: 1, outs: 1, matches: 1 });
    expect(stats.find((s) => s.name === "F")).toMatchObject({ catches: 1, rating: 12 });
    expect(stats.find((s) => s.name === "X")).toMatchObject({ wickets: 1 });
  });
});
