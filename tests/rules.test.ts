import { describe, expect, it } from "vitest";
import { bowlingStatus, chaseInfo, isFreeHit, thisOver, validateBall } from "@/lib/scoring";
import { battingPoints, bowlingPoints, computePlayerStats, matchAwards, matchRatings, pressureIndex, wicketValue } from "@/lib/ratings";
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
    expect(validateBall(rules, inn([]), next({ extra: "lb", extraRuns: 1, wicket: bowled }))).toMatch(/leg-bye/);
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
describe("MVP ratings", () => {
  it("batting: 1 per 10 runs plus strike rate, share and pressure", () => {
    // 30 off 12; team 60 off 40 balls (1.5 a ball): base 3 + SR (30-18)/10 = 1.2 + share 30/60*4 = 2 + pressure 0
    expect(battingPoints({ runs: 30, balls: 12, teamRuns: 60, teamBatRuns: 60, teamBalls: 40, pressureRuns: 0 })).toBeCloseTo(6.2);
    // a slow innings loses points against the team's rate
    expect(battingPoints({ runs: 5, balls: 10, teamRuns: 60, teamBatRuns: 60, teamBalls: 40, pressureRuns: 0 })).toBeCloseTo(0.5 - 1 + 1 / 3);
  });

  it("wicket value depends on batting position and runs made", () => {
    expect(wicketValue(1, 0)).toBe(2.5);
    expect(wicketValue(3, 20)).toBe(3);
    expect(wicketValue(8, 80)).toBe(3.5); // runs capped at 50
  });

  it("bowling: wicket values, hauls, maidens, partnerships and economy", () => {
    // 2 wickets (2.5 + 2) + haul 1 + 1 maiden 1.5 + stand of 30 broken 1.5 + economy (12 balls, match 1.5/ball = 18, gave 8) 2
    expect(
      bowlingPoints({ wicketValues: [2.5, 2], partnerships: [30, 5], maidens: 1, balls: 12, runs: 8, matchRunsPerBall: 1.5 }),
    ).toBeCloseTo(10.5);
  });

  it("pressure rises with wickets and the required rate", () => {
    expect(pressureIndex(0, null)).toBe(0);
    expect(pressureIndex(3, null)).toBeCloseTo(0.3);
    expect(pressureIndex(0, { needed: 24, ballsLeft: 12 })).toBeCloseTo(0.25); // 12 an over
    expect(pressureIndex(9, { needed: 60, ballsLeft: 6 })).toBe(1);
  });

  it("fielding: 20% of the wicket for a catch, the full value for a run out", () => {
    const m = {
      stage: "league", status: "live", oversPerInnings: 6, result: null,
      innings: [inn([
        ball({ runs: 4 }),
        ball({ wicket: { kind: "caught", playerOut: "A", fielder: "F" } }),
        ball({ batter: "C", nonStriker: "B", wicket: { kind: "run out", playerOut: "B", fielder: "R" } }),
      ])],
    } as unknown as Match;
    const stats = computePlayerStats([m]);
    expect(stats.find((s) => s.name === "A")).toMatchObject({ runs: 4, balls: 2, fours: 1, outs: 1, matches: 1 });
    expect(stats.find((s) => s.name === "F")).toMatchObject({ catches: 1, fielding: 0.5 }); // opener: 2.5 * 20%
    expect(stats.find((s) => s.name === "R")).toMatchObject({ runOuts: 1, fielding: 2.5 });
    expect(stats.find((s) => s.name === "X")).toMatchObject({ wickets: 1 });
  });

  it("match awards: MVP, best batter, bowler and fielder once there is a result", () => {
    const first = { ...inn([ball({ runs: 6 }), ball({ wicket: { kind: "caught", playerOut: "A", fielder: "F" } })]), closed: true };
    const second: Innings = { ...inn([ball({ batter: "P", nonStriker: "Q", bowler: "A", runs: 4 }), ball({ batter: "P", nonStriker: "Q", bowler: "A", runs: 4 })]), battingTeamId: "t2", bowlingTeamId: "t1", closed: true };
    const m = { stage: "final", status: "completed", oversPerInnings: 6, result: { winnerTeamId: "t2", text: "", noResult: false }, innings: [first, second] } as unknown as Match;
    const awards = matchAwards(m);
    expect(awards.map((a) => a.key)).toEqual(["mvp", "batter", "bowler", "fielder"]);
    expect(awards[0]!.name).toBe(matchRatings(m).find((r) => r.playerOfMatch)!.name);
    expect(awards[1]).toMatchObject({ name: "P", teamId: "t2", detail: "8* (2)" });
    expect(awards[2]).toMatchObject({ name: "X", detail: "1/6 (0.2 ov)" });
    expect(awards[3]).toMatchObject({ name: "F", detail: "1 catch" });
    expect(matchAwards({ ...m, status: "live", result: null })).toEqual([]);
    expect(matchAwards({ ...m, result: { winnerTeamId: null, text: "", noResult: true } })).toEqual([]);
  });

  it("the MVP comes from the winning side, or either side in a tie", () => {
    // A (t1) scores 10 of 10 and has more points than anyone on t2.
    const first = { ...inn([ball({ runs: 6 }), ball({ runs: 4 })]), closed: true };
    const reply = { ...inn([1, 2, 3].map((runs) => ball({ batter: "P", nonStriker: "Q", bowler: "B", runs }))), battingTeamId: "t2", bowlingTeamId: "t1", closed: true };
    const m = (winnerTeamId: string | null) =>
      ({ stage: "league", status: "completed", oversPerInnings: 6, result: { winnerTeamId, text: "", noResult: false }, innings: [first, reply] }) as unknown as Match;
    expect(matchAwards(m(null))[0]).toMatchObject({ key: "mvp", name: "A" });
    expect(matchAwards(m("t2"))[0]).toMatchObject({ key: "mvp", teamId: "t2" });
  });

  it("season stats count league matches only, not the semi-final or final", () => {
    const m = (stage: Match["stage"]) =>
      ({ stage, status: "live", oversPerInnings: 6, result: null, innings: [inn([ball({ runs: 4 })])] }) as unknown as Match;
    expect(computePlayerStats([m("semi"), m("final")])).toEqual([]);
    const stats = computePlayerStats([m("league"), m("semi"), m("final")]);
    expect(stats.find((s) => s.name === "A")).toMatchObject({ matches: 1, runs: 4 });
  });

  it("match impact rewards the winners, the winning hit and the player of the match", () => {
    const first = inn([ball({ runs: 6 }), ball({ runs: 4 })]);
    const second: Innings = { ...inn([ball({ batter: "P", nonStriker: "Q", bowler: "A", runs: 6 }), ball({ batter: "P", nonStriker: "Q", bowler: "A", runs: 6 })]), battingTeamId: "t2", bowlingTeamId: "t1", closed: true };
    const m = {
      status: "completed", oversPerInnings: 6, result: { winnerTeamId: "t2", text: "", noResult: false },
      innings: [{ ...first, closed: true }, second],
    } as unknown as Match;
    const ratings = matchRatings(m);
    const p = ratings.find((r) => r.name === "P")!;
    expect(p.playerOfMatch).toBe(true);
    // 25% of own points (chase won with 4+ overs to spare) + 1 winning hit + 1 player of the match
    expect(p.impact).toBeCloseTo((p.batting + p.bowling + p.fielding) * 0.25 + 2);
    expect(ratings.find((r) => r.name === "A")!.impact).toBe(0); // losing side
    expect(p.total).toBeCloseTo(p.batting + p.bowling + p.fielding + p.impact);
  });
});
