import { describe, expect, it } from "vitest";
import { decideResult, summarizeInnings, runProgress } from "@/lib/scoring";
import { computePointsTable } from "@/lib/points";
import { resolveKnockouts } from "@/lib/knockouts";
import type { BallEvent, Innings, Match, Team } from "@/types";

let n = 0;
const ball = (over: Partial<BallEvent> = {}): BallEvent => ({
  id: `e${n++}`,
  batter: "Bat1",
  bowler: "Bowl1",
  runs: 0,
  extra: null,
  extraRuns: 0,
  wicket: null,
  at: 0,
  ...over,
});

const innings = (bat: string, bowl: string, events: BallEvent[]): Innings => ({
  battingTeamId: bat,
  bowlingTeamId: bowl,
  events,
  closed: true,
});

const team = (id: string): Team => ({
  id,
  name: `Team ${id.toUpperCase()}`,
  slug: id,
  initial: id.toUpperCase(),
  color: "#000",
  captain: "",
  ownerUid: null,
  purse: 1000,
  spent: 0,
  playerIds: [],
});

describe("summarizeInnings", () => {
  it("adds runs, extras and legal balls", () => {
    const s = summarizeInnings(
      innings("a", "b", [
        ball({ runs: 4 }),
        ball({ extra: "wd", extraRuns: 1 }),
        ball({ extra: "nb", extraRuns: 1, runs: 6 }),
        ball({ extra: "lb", extraRuns: 2 }),
        ball({ wicket: { kind: "bowled", playerOut: "Bat1" } }),
      ]),
    );
    expect(s.runs).toBe(14);
    expect(s.legalBalls).toBe(3);
    expect(s.overs).toBe("0.3");
    expect(s.wickets).toBe(1);
    expect(s.extras).toEqual({ wd: 1, nb: 1, b: 0, lb: 2, total: 4 });

    const bat = s.batting.find((b) => b.name === "Bat1")!;
    expect(bat).toMatchObject({ runs: 10, balls: 4, fours: 1, sixes: 1, out: true, dismissal: "b Bowl1" });

    const bowl = s.bowling[0]!;
    // Leg-byes are not charged to the bowler.
    expect(bowl).toMatchObject({ runs: 12, wickets: 1, overs: "0.3" });
  });

  it("does not credit the bowler with a run out", () => {
    const s = summarizeInnings(innings("a", "b", [ball({ wicket: { kind: "run out", playerOut: "Bat1" } })]));
    expect(s.wickets).toBe(1);
    expect(s.bowling[0]!.wickets).toBe(0);
  });

  it("counts a maiden over", () => {
    const s = summarizeInnings(innings("a", "b", Array.from({ length: 6 }, () => ball())));
    expect(s.bowling[0]!.maidens).toBe(1);
  });
});

describe("decideResult and points table", () => {
  const teams = [team("a"), team("b"), team("c")];
  const match = (over: Partial<Match>): Match => ({
    id: "m",
    matchNo: 1,
    label: "Match 1",
    stage: "league",
    date: "",
    time: "",
    venue: "",
    homeTeamId: "a",
    awayTeamId: "b",
    oversPerInnings: 1,
    maxOversPerBowler: 1,
    status: "completed",
    innings: [],
    result: null,
    ...over,
  });

  it("defending side wins by runs, chasing side by wickets", () => {
    const m = match({
      innings: [
        innings("a", "b", [ball({ runs: 6 }), ball({ runs: 6 })]),
        innings("b", "a", [ball({ runs: 4 }), ball({ wicket: { kind: "bowled", playerOut: "Bat1" } })]),
      ],
    });
    expect(decideResult(m, teams)).toMatchObject({ winnerTeamId: "a", text: "Team A won by 8 runs" });

    const chase = match({
      innings: [innings("a", "b", [ball({ runs: 1 })]), innings("b", "a", [ball({ runs: 2 })])],
    });
    expect(decideResult(chase, teams)).toMatchObject({ winnerTeamId: "b", text: "Team B won by 8 wickets" });
  });

  it("sorts by points then NRR and gives 1 point each for no result", () => {
    const m1 = match({
      id: "m1",
      innings: [innings("a", "b", [ball({ runs: 6 })]), innings("b", "a", [ball({ runs: 1 })])],
    });
    m1.result = decideResult(m1, teams);
    const m2 = match({
      id: "m2",
      homeTeamId: "b",
      awayTeamId: "c",
      status: "abandoned",
      result: { winnerTeamId: null, text: "No result", noResult: true },
    });

    const table = computePointsTable(teams, [m1, m2]);
    // B and C both have 1 point; C's NRR (0) beats B's (-30).
    expect(table.map((r) => r.team.id)).toEqual(["a", "c", "b"]);
    expect(table[0]).toMatchObject({ played: 1, won: 1, points: 2 });
    expect(table[1]).toMatchObject({ played: 1, noResult: 1, points: 1 });
    expect(table[2]).toMatchObject({ played: 2, lost: 1, noResult: 1, points: 1 });
    // A: 6 runs in 1 ball faced (36 rpo) vs 1 run conceded in 1 ball (6 rpo)
    expect(table[0]!.nrr).toBeCloseTo(30);
  });

  it("ignores the final and upcoming matches", () => {
    const table = computePointsTable(teams, [match({ stage: "final" }), match({ status: "upcoming" })]);
    expect(table.every((r) => r.played === 0)).toBe(true);
  });
});

describe("runProgress", () => {
  it("gives the score after each legal ball, with wides and no-balls at the ball they follow", () => {
    const e = (over: object) => ({ id: "x", batter: "A", bowler: "X", runs: 0, extra: null, extraRuns: 0, wicket: null, at: 0, ...over });
    const innings = {
      battingTeamId: "a", bowlingTeamId: "b", closed: false,
      events: [e({ runs: 4 }), e({ extra: "wd", extraRuns: 1 }), e({ wicket: { kind: "bowled", playerOut: "A" } }), e({ runs: 2 })],
    } as unknown as Match["innings"][number];
    expect(runProgress(innings)).toEqual([
      { runs: 0, wickets: 0 }, { runs: 5, wickets: 0 }, { runs: 5, wickets: 1 }, { runs: 7, wickets: 1 },
    ]);
    expect(runProgress({ ...innings, events: [] })).toEqual([{ runs: 0, wickets: 0 }]);
  });
});

describe("knockouts", () => {
  const teams = [team("a"), team("b"), team("c")];
  const match = (over: Partial<Match>): Match => ({
    id: "m",
    matchNo: 1,
    label: "Match",
    stage: "league",
    date: "",
    time: "",
    venue: "",
    homeTeamId: "a",
    awayTeamId: "b",
    oversPerInnings: 1,
    maxOversPerBowler: 1,
    status: "completed",
    innings: [],
    result: null,
    ...over,
  });
  const done = (id: string, home: string, away: string, winner: string | null) =>
    match({ id, homeTeamId: home, awayTeamId: away, status: "completed", result: { winnerTeamId: winner, text: "", noResult: false } });
  const fin = () => match({ id: "final", stage: "final", homeTeamId: null, awayTeamId: null, status: "upcoming", innings: [], result: null });

  it("waits for every league match before filling the Final", () => {
    const ms = [done("m1", "a", "b", "a"), match({ id: "m2", status: "upcoming", innings: [] }), fin()];
    expect(resolveKnockouts(teams, ms)).toEqual([]);
  });

  // a beats b, a beats c, b beats c: a 1st, b 2nd, c 3rd.
  const league = [done("m1", "a", "b", "a"), done("m2", "c", "a", "a"), done("m3", "b", "c", "b")];

  it("puts the top two teams in the Final", () => {
    expect(resolveKnockouts(teams, [...league, fin()])).toEqual([{ id: "final", homeTeamId: "a", awayTeamId: "b" }]);
    expect(resolveKnockouts(teams, [...league, { ...fin(), homeTeamId: "a", awayTeamId: "b" }])).toEqual([]);
  });

  it("empties the Final again if a league match is reopened", () => {
    const reopened = [league[0]!, league[1]!, match({ id: "m3", status: "live" })];
    expect(resolveKnockouts(teams, [...reopened, { ...fin(), homeTeamId: "a", awayTeamId: "b" }])).toEqual([
      { id: "final", homeTeamId: null, awayTeamId: null },
    ]);
  });

  it("never changes a Final that has started", () => {
    const liveFinal = { ...fin(), status: "live" as const, homeTeamId: "x", awayTeamId: "y" };
    expect(resolveKnockouts(teams, [...league, liveFinal])).toEqual([]);
  });
});
