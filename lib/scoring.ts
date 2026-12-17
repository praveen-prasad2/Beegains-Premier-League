/**
 * Pure scorecard maths. A match stores only raw ball events per innings;
 * every total, batting line and bowling figure is derived here, so the
 * scorecard can never drift from the ball-by-ball record.
 */
import type { BallEvent, Innings, Match, MatchResult, Team } from "@/types";
import { oversFromBalls } from "@/lib/utils";
import { SEASON } from "@/lib/season";

export interface BattingLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal: string;
}

export interface BowlingLine {
  name: string;
  balls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: string;
}

export interface InningsSummary {
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  extras: { wd: number; nb: number; b: number; lb: number; total: number };
  batting: BattingLine[];
  bowling: BowlingLine[];
  closed: boolean;
}

export const isLegal = (e: BallEvent) => e.extra !== "wd" && e.extra !== "nb";

/** Total runs the ball adds to the team score. */
export const ballRuns = (e: BallEvent) => e.runs + e.extraRuns;

/** Runs charged to the bowler (byes and leg-byes are not). */
const bowlerRuns = (e: BallEvent) =>
  e.extra === "b" || e.extra === "lb" ? e.runs : e.runs + e.extraRuns;

const creditsBowler = (kind: string) => kind !== "run out" && kind !== "retired out";

export function dismissalText(w: NonNullable<BallEvent["wicket"]>, bowler: string): string {
  switch (w.kind) {
    case "bowled":
      return `b ${bowler}`;
    case "caught":
      return w.fielder && w.fielder !== bowler ? `c ${w.fielder} b ${bowler}` : `c & b ${bowler}`;
    case "stumped":
      return w.fielder ? `st ${w.fielder} b ${bowler}` : `st b ${bowler}`;
    case "hit wicket":
      return `hit wicket b ${bowler}`;
    case "run out":
      return w.fielder ? `run out (${w.fielder})` : "run out";
    case "retired out":
      return "retired out";
  }
}

export function summarizeInnings(innings: Innings): InningsSummary {
  const batters = new Map<string, BattingLine>();
  const bowlers = new Map<string, BowlingLine & { overRuns: Map<number, number> }>();
  const extras = { wd: 0, nb: 0, b: 0, lb: 0, total: 0 };
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  const batter = (name: string) => {
    let line = batters.get(name);
    if (!line) {
      line = { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, dismissal: "not out" };
      batters.set(name, line);
    }
    return line;
  };
  const bowler = (name: string) => {
    let line = bowlers.get(name);
    if (!line) {
      line = { name, balls: 0, overs: "0.0", maidens: 0, runs: 0, wickets: 0, economy: "0.00", overRuns: new Map() };
      bowlers.set(name, line);
    }
    return line;
  };

  for (const e of innings.events) {
    const overIndex = Math.floor(legalBalls / 6);
    runs += ballRuns(e);
    if (e.extra) {
      extras[e.extra] += e.extraRuns;
      extras.total += e.extraRuns;
    }

    const bat = batter(e.batter);
    if (e.nonStriker) batter(e.nonStriker);
    bat.runs += e.runs;
    if (e.extra !== "wd") bat.balls += 1;
    if (e.runs === 4) bat.fours += 1;
    if (e.runs === 6) bat.sixes += 1;

    const bowl = bowler(e.bowler);
    const conceded = bowlerRuns(e);
    bowl.runs += conceded;
    bowl.overRuns.set(overIndex, (bowl.overRuns.get(overIndex) ?? 0) + conceded);
    if (isLegal(e)) {
      bowl.balls += 1;
      legalBalls += 1;
    }

    if (e.wicket) {
      wickets += 1;
      const out = batter(e.wicket.playerOut);
      out.out = true;
      out.dismissal = dismissalText(e.wicket, e.bowler);
      if (creditsBowler(e.wicket.kind)) bowl.wickets += 1;
    }
  }

  const bowling: BowlingLine[] = [...bowlers.values()].map(({ overRuns, ...line }) => {
    // A maiden is a completed over (6 legal balls by this bowler) with 0 runs conceded.
    let maidens = 0;
    const ballsPerOver = new Map<number, number>();
    let count = 0;
    for (const e of innings.events) {
      if (isLegal(e)) count += 1;
      if (e.bowler === line.name && isLegal(e)) {
        const over = Math.floor((count - 1) / 6);
        ballsPerOver.set(over, (ballsPerOver.get(over) ?? 0) + 1);
      }
    }
    for (const [over, balls] of ballsPerOver) {
      if (balls === 6 && (overRuns.get(over) ?? 0) === 0) maidens += 1;
    }
    return {
      ...line,
      maidens,
      overs: oversFromBalls(line.balls),
      economy: line.balls ? ((line.runs / line.balls) * 6).toFixed(2) : "0.00",
    };
  });

  return {
    battingTeamId: innings.battingTeamId,
    bowlingTeamId: innings.bowlingTeamId,
    runs,
    wickets,
    legalBalls,
    overs: oversFromBalls(legalBalls),
    extras,
    batting: [...batters.values()],
    bowling,
    closed: innings.closed,
  };
}

/** "Over 3.4" label for a ball, plus a short code for the feed chip. */
export function ballFeed(innings: Innings): { event: BallEvent; label: string; code: string }[] {
  let legal = 0;
  return innings.events.map((e) => {
    const label = `${Math.floor(legal / 6)}.${(legal % 6) + 1}`;
    if (isLegal(e)) legal += 1;
    let code = String(e.runs);
    if (e.extra === "wd") code = e.extraRuns > 1 ? `${e.extraRuns}wd` : "wd";
    if (e.extra === "nb") code = e.runs ? `nb+${e.runs}` : "nb";
    if (e.extra === "b") code = `${e.extraRuns}b`;
    if (e.extra === "lb") code = `${e.extraRuns}lb`;
    if (e.wicket) code = "W";
    return { event: e, label, code };
  });
}

/** Fall of wickets: "23-1 (Ajmal, 3.2 ov)". */
export function fallOfWickets(innings: Innings): { score: string; player: string; over: string }[] {
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  const out: { score: string; player: string; over: string }[] = [];
  for (const e of innings.events) {
    runs += ballRuns(e);
    if (isLegal(e)) legal += 1;
    if (e.wicket) {
      wickets += 1;
      out.push({ score: `${runs}-${wickets}`, player: e.wicket.playerOut, over: oversFromBalls(legal) });
    }
  }
  return out;
}

/** Plain-English line for one ball: "Ansar to Ajmal, FOUR" / "... OUT, c Safvan b Ansar". */
export function describeBall(e: BallEvent): string {
  const parts: string[] = [];
  if (e.extra === "wd") parts.push(e.extraRuns > 1 ? `wide + ${e.extraRuns - 1} run${e.extraRuns > 2 ? "s" : ""}` : "wide");
  else if (e.extra === "nb") parts.push(e.runs ? `no-ball + ${e.runs} off the bat` : "no-ball");
  else if (e.extra === "b") parts.push(`${e.extraRuns} bye${e.extraRuns === 1 ? "" : "s"}`);
  else if (e.extra === "lb") parts.push(`${e.extraRuns} leg-bye${e.extraRuns === 1 ? "" : "s"}`);
  else parts.push(e.runs === 4 ? "FOUR" : e.runs === 6 ? "SIX" : e.runs === 0 ? "no run" : `${e.runs} run${e.runs === 1 ? "" : "s"}`);
  if (e.wicket) parts.push(`OUT! ${e.wicket.playerOut} ${dismissalText(e.wicket, e.bowler)}`);
  return `${e.bowler} to ${e.batter}: ${parts.join(", ")}`;
}

/** Winner from the two innings totals. */
export function decideResult(match: Match, teams: Team[]): MatchResult {
  const [first, second] = match.innings;
  if (!first || !second) {
    return { winnerTeamId: null, text: "No result", noResult: true };
  }
  const a = summarizeInnings(first);
  const b = summarizeInnings(second);
  const name = (id: string) => teams.find((t) => t.id === id)?.name ?? "Team";

  if (a.runs === b.runs) return { winnerTeamId: null, text: "Match tied", noResult: false };
  if (a.runs > b.runs) {
    const margin = a.runs - b.runs;
    return {
      winnerTeamId: a.battingTeamId,
      text: `${name(a.battingTeamId)} won by ${margin} run${margin === 1 ? "" : "s"}`,
      noResult: false,
    };
  }
  const wicketsLeft = SEASON.wicketsPerInnings - b.wickets;
  return {
    winnerTeamId: b.battingTeamId,
    text: `${name(b.battingTeamId)} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`,
    noResult: false,
  };
}

// ---------------------------------------------------------------- laws of the game

/** Legal-ball count before each event, so every ball knows its over. */
function overOf(events: BallEvent[]): number[] {
  let legal = 0;
  return events.map((e) => {
    const over = Math.floor(legal / 6);
    if (isLegal(e)) legal += 1;
    return over;
  });
}

/**
 * Free hit: the delivery after a no-ball (it carries over if that next ball
 * is a wide or another no-ball).
 */
export function isFreeHit(events: BallEvent[]): boolean {
  let free = false;
  for (const e of events) {
    if (e.extra === "nb") free = true;
    else if (e.extra !== "wd") free = false;
  }
  return free;
}

/** Batters who are out in this innings. */
export function battersOut(innings: Innings): Set<string> {
  return new Set(innings.events.filter((e) => e.wicket).map((e) => e.wicket!.playerOut));
}

/** Who must / may bowl the next ball. */
export function bowlingStatus(innings: Innings, maxOversPerBowler: number) {
  const overs = overOf(innings.events);
  const legal = innings.events.filter(isLegal).length;
  const current = Math.floor(legal / 6);
  const thisOver = innings.events.filter((_, i) => overs[i] === current);
  const lastOver = innings.events.filter((_, i) => overs[i] === current - 1);
  const ballsBy = new Map<string, number>();
  for (const e of innings.events) if (isLegal(e)) ballsBy.set(e.bowler, (ballsBy.get(e.bowler) ?? 0) + 1);
  return {
    /** Mid-over, the same bowler must finish it. */
    mustBowl: thisOver[0]?.bowler ?? null,
    /** At the start of an over, the previous over's bowler can't bowl it. */
    previousBowler: thisOver.length === 0 ? (lastOver[lastOver.length - 1]?.bowler ?? null) : null,
    /** Bowlers who have used up their overs. */
    bowledOut: new Set([...ballsBy].filter(([, b]) => b >= maxOversPerBowler * 6).map(([n]) => n)),
    ballsBy,
  };
}

type BallInputLike = Pick<BallEvent, "batter" | "bowler" | "runs" | "extra" | "extraRuns" | "wicket"> & {
  nonStriker?: string;
};

/** Checks a ball against the laws of cricket. Returns an error message or null. */
export function validateBall(match: Pick<Match, "oversPerInnings" | "maxOversPerBowler">, innings: Innings, ball: BallInputLike): string | null {
  const s = summarizeInnings(innings);
  if (s.legalBalls >= match.oversPerInnings * 6) return "All overs have been bowled.";
  if (s.wickets >= SEASON.wicketsPerInnings) return "The side is all out.";

  const out = battersOut(innings);
  if (out.has(ball.batter)) return `${ball.batter} is already out.`;
  if (ball.nonStriker && out.has(ball.nonStriker)) return `${ball.nonStriker} is already out.`;
  if (ball.nonStriker && ball.nonStriker === ball.batter) return "Striker and non-striker must be different players.";

  const bowling = bowlingStatus(innings, match.maxOversPerBowler);
  if (bowling.mustBowl && ball.bowler !== bowling.mustBowl) {
    return `${bowling.mustBowl} is bowling this over and must finish it.`;
  }
  if (!bowling.mustBowl) {
    if (bowling.previousBowler && ball.bowler === bowling.previousBowler) {
      return `${ball.bowler} bowled the last over. A bowler can't bowl two overs in a row.`;
    }
    if (bowling.bowledOut.has(ball.bowler)) {
      return `${ball.bowler} has bowled the maximum ${match.maxOversPerBowler} overs.`;
    }
  }

  if (ball.wicket) {
    const kind = ball.wicket.kind;
    const runOut = kind === "run out" || kind === "retired out";
    if (isFreeHit(innings.events) && !runOut) return "Free hit: the batter can only be out run out.";
    if (ball.extra === "nb" && !runOut) return "Off a no-ball the batter can only be out run out.";
    if ((ball.extra === "b" || ball.extra === "lb") && !runOut) return "Off a bye or leg-bye the batter can only be out run out.";
    if (ball.extra === "wd" && !runOut && kind !== "stumped" && kind !== "hit wicket") {
      return "Off a wide the batter can only be out stumped, run out or hit wicket.";
    }
    if (!runOut && ball.wicket.playerOut !== ball.batter) return `Only the striker can be out ${kind}.`;
    if (ball.wicket.playerOut !== ball.batter && ball.wicket.playerOut !== ball.nonStriker) {
      return "The batter out must be the striker or the non-striker.";
    }
  }
  return null;
}

/** Current run rate, plus target and required rate in a chase. */
export function chaseInfo(match: Match): { crr: string; target: number | null; need: number | null; ballsLeft: number | null; rrr: string | null } | null {
  const inn = match.innings[match.innings.length - 1];
  if (!inn) return null;
  const s = summarizeInnings(inn);
  const crr = s.legalBalls ? ((s.runs / s.legalBalls) * 6).toFixed(2) : "0.00";
  if (match.innings.length < 2) return { crr, target: null, need: null, ballsLeft: null, rrr: null };
  const target = summarizeInnings(match.innings[0]!).runs + 1;
  const need = Math.max(0, target - s.runs);
  const ballsLeft = Math.max(0, match.oversPerInnings * 6 - s.legalBalls);
  return { crr, target, need, ballsLeft, rrr: ballsLeft ? ((need / ballsLeft) * 6).toFixed(2) : "–" };
}

/** Balls of the over in progress, as feed codes. */
export function thisOver(innings: Innings): string[] {
  const feed = ballFeed(innings);
  const overs = overOf(innings.events);
  const legal = innings.events.filter(isLegal).length;
  let current = Math.floor(legal / 6);
  // Straight after the 6th ball, show the completed over.
  if (legal > 0 && legal % 6 === 0 && overs[overs.length - 1] === current - 1) current -= 1;
  return feed.filter((_, i) => overs[i] === current).map((f) => f.code);
}

/** Team score after each legal ball (index 0 = before the first). Wides and no-balls count at the ball they follow. */
export function runProgress(innings: Innings): { runs: number; wickets: number }[] {
  const out = [{ runs: 0, wickets: 0 }];
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  for (const e of innings.events) {
    runs += ballRuns(e);
    if (e.wicket) wickets += 1;
    if (isLegal(e)) legal += 1;
    out[legal] = { runs, wickets };
  }
  return out;
}
