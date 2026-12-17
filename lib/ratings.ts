/**
 * Player stats and MVP ratings from the ball-by-ball record of every match.
 *
 *   MVP rating = Batting + Bowling + Fielding + Match impact
 *
 * One point is worth about 10 runs. Every part is worked out match by match and
 * then added up over the season.
 *
 * Batting
 *   - 1 point per 10 runs.
 *   - Strike rate against the team: runs scored above (or below) what the team's
 *     own scoring rate would have made from the same balls, 1 point per 10.
 *   - Share of the team total: +0.4 for every 10% of the team's runs.
 *   - Pressure: each run is worth extra when it is scored under pressure
 *     (see "Pressure index"), 1 point per 10 pressure-weighted runs.
 *
 * Bowling
 *   - Each wicket is worth its base wicket value (below). Run outs go to the
 *     fielder, not the bowler.
 *   - Multiple wickets: +1 for 2 in a match, +2 for 3, +3 for 4 or more.
 *   - +1.5 per maiden over.
 *   - Breaking a partnership of 20+ runs: +0.5 per 10 runs of that partnership.
 *   - Economy against the match: runs saved compared with the match's own scoring
 *     rate over the same balls, 1 point per 5 runs saved (or lost if expensive).
 *
 * Base wicket value (depends on who was dismissed)
 *   - Batting position: openers (1–2) 2.5, 3–4 2, 5–6 1.5, 7 onwards 1.
 *   - Plus the batter's contribution: +0.5 per 10 runs they had made (up to 50).
 *
 * Fielding
 *   - Catch or stumping: 20% of the base wicket value.
 *   - Run out: the full base wicket value (the scorer records one fielder, who is
 *     treated as making the direct hit).
 *
 * Match impact (completed matches with a result)
 *   - Winning side: +25% of the player's batting, bowling and fielding points in
 *     that match, or +50% in a close finish (won by 10 runs or fewer, or with the
 *     winning runs in the last over).
 *   - Crucial moments: +1 for hitting the winning runs, +1 for the bowler (or the
 *     run-out fielder) who takes the last wicket to win the match.
 *   - Player of the match (highest batting + bowling + fielding on the winning
 *     side; either side if there is no winner, e.g. a tie): +1.
 *
 * Pressure index (0 to 1, for every ball)
 *   - +0.1 per wicket already down (up to 0.5).
 *   - In a chase: +0.1 for every 1.6 the required rate is above 8 an over (up to 0.5).
 */
import type { Match } from "@/types";
import { ballRuns, isLegal, summarizeInnings } from "@/lib/scoring";

export interface RatingParts {
  batting: number;
  bowling: number;
  fielding: number;
  impact: number;
}

export interface PlayerStats extends RatingParts {
  name: string;
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  highScore: number;
  notOuts: number;
  outs: number;
  thirties: number;
  fifties: number;
  ballsBowled: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  best: { wickets: number; runs: number } | null;
  catches: number;
  stumpings: number;
  runOuts: number;
  /** Player of the match awards. */
  playerOfMatch: number;
  /** Batting + bowling + fielding + impact, to one decimal place. */
  rating: number;
}

export interface MatchRating extends RatingParts {
  name: string;
  teamId: string;
  total: number;
  playerOfMatch: boolean;
}

export const strikeRate = (p: PlayerStats) => (p.balls ? (p.runs / p.balls) * 100 : 0);
export const economy = (p: PlayerStats) => (p.ballsBowled ? (p.runsConceded / p.ballsBowled) * 6 : 0);
export const average = (p: PlayerStats) => (p.outs ? p.runs / p.outs : p.runs);

/** Rounds to one decimal place. */
export const r1 = (x: number) => Math.round(x * 10) / 10;

/** What getting this batter out is worth: batting position plus the runs they had made. */
export function wicketValue(position: number, runsMade: number): number {
  const byPosition = position <= 2 ? 2.5 : position <= 4 ? 2 : position <= 6 ? 1.5 : 1;
  return byPosition + Math.min(Math.max(runsMade, 0), 50) / 20;
}

/** How much pressure the batting side is under before a ball, from 0 to 1. */
export function pressureIndex(wicketsDown: number, chase: { needed: number; ballsLeft: number } | null): number {
  let p = Math.min(wicketsDown * 0.1, 0.5);
  if (chase && chase.needed > 0 && chase.ballsLeft > 0) {
    const required = (chase.needed / chase.ballsLeft) * 6;
    p += Math.min(Math.max((required - 8) / 16, 0), 0.5);
  }
  return Math.min(p, 1);
}

export interface BattingInput {
  runs: number;
  balls: number;
  /** Team total, extras included. */
  teamRuns: number;
  /** Runs off the bat and balls faced by the whole team. */
  teamBatRuns: number;
  teamBalls: number;
  /** Sum of runs × pressure index for every ball this batter scored off. */
  pressureRuns: number;
}

export function battingPoints(i: BattingInput): number {
  const base = i.runs / 10;
  const teamRate = i.teamBalls ? i.teamBatRuns / i.teamBalls : 0;
  const strike = i.balls ? (i.runs - i.balls * teamRate) / 10 : 0;
  const share = i.teamRuns > 0 ? (i.runs / i.teamRuns) * 4 : 0;
  const pressure = i.pressureRuns / 10;
  return base + strike + share + pressure;
}

export interface BowlingInput {
  /** Base wicket value of each wicket the bowler took. */
  wicketValues: number[];
  /** Partnership broken by each of those wickets. */
  partnerships: number[];
  maidens: number;
  balls: number;
  runs: number;
  /** Runs per legal ball across the whole match. */
  matchRunsPerBall: number;
}

export function bowlingPoints(i: BowlingInput): number {
  const n = i.wicketValues.length;
  const wickets = i.wicketValues.reduce((a, b) => a + b, 0);
  const haul = n >= 4 ? 3 : n === 3 ? 2 : n === 2 ? 1 : 0;
  const maidens = i.maidens * 1.5;
  const stands = i.partnerships.reduce((a, p) => a + (p >= 20 ? p / 20 : 0), 0);
  const economyPts = i.balls ? (i.matchRunsPerBall * i.balls - i.runs) / 5 : 0;
  return wickets + haul + maidens + stands + economyPts;
}

/** Batting, bowling, fielding and impact points for everyone who played in one match. */
export function matchRatings(match: Match): MatchRating[] {
  const out = new Map<string, MatchRating>();
  const get = (name: string, teamId: string) => {
    let r = out.get(name);
    if (!r) {
      r = { name, teamId, batting: 0, bowling: 0, fielding: 0, impact: 0, total: 0, playerOfMatch: false };
      out.set(name, r);
    }
    return r;
  };
  if (match.innings.length === 0) return [];

  const sums = match.innings.map(summarizeInnings);
  const matchRuns = sums.reduce((a, s) => a + s.runs, 0);
  const matchBalls = sums.reduce((a, s) => a + s.legalBalls, 0);
  const matchRunsPerBall = matchBalls ? matchRuns / matchBalls : 0;
  const maxBalls = match.oversPerInnings * 6;

  // Who took the last wicket of each innings (bowler, or run-out fielder).
  const lastWicketTaker: (string | null)[] = [];
  const lastBall: ({ batter: string; runs: number } | null)[] = [];

  const firstTotal = sums[0]?.runs ?? 0;

  match.innings.forEach((inn, idx) => {
    const sum = summarizeInnings(inn);
    const target = idx === 1 ? firstTotal + 1 : null;
    const order = new Map<string, number>();
    const seen = (n?: string | null) => {
      if (n && !order.has(n)) order.set(n, order.size + 1);
    };
    const runsSoFar = new Map<string, number>();
    const pressureRuns = new Map<string, number>();
    const bowlerWickets = new Map<string, { values: number[]; stands: number[] }>();
    let total = 0;
    let wickets = 0;
    let balls = 0;
    let standStart = 0;
    let taker: string | null = null;

    for (const e of inn.events) {
      seen(e.batter);
      seen(e.nonStriker);
      const chase = target != null ? { needed: target - total, ballsLeft: maxBalls - balls } : null;
      const p = pressureIndex(wickets, chase);
      runsSoFar.set(e.batter, (runsSoFar.get(e.batter) ?? 0) + e.runs);
      pressureRuns.set(e.batter, (pressureRuns.get(e.batter) ?? 0) + e.runs * p);
      total += ballRuns(e);
      if (isLegal(e)) balls += 1;

      const w = e.wicket;
      if (!w) continue;
      wickets += 1;
      const stand = total - standStart;
      standStart = total;
      if (w.kind === "retired out") continue;
      const value = wicketValue(order.get(w.playerOut) ?? order.size + 1, runsSoFar.get(w.playerOut) ?? 0);

      if (w.kind === "run out") {
        if (w.fielder) {
          get(w.fielder, inn.bowlingTeamId).fielding += value;
          taker = w.fielder;
        }
        continue;
      }
      const bw = bowlerWickets.get(e.bowler) ?? { values: [], stands: [] };
      bw.values.push(value);
      bw.stands.push(stand);
      bowlerWickets.set(e.bowler, bw);
      taker = e.bowler;
      if (w.kind === "caught" || w.kind === "stumped") {
        // Caught & bowled: no fielder recorded, so the bowler took the catch.
        get(w.fielder || e.bowler, inn.bowlingTeamId).fielding += value * 0.2;
      }
    }

    lastWicketTaker[idx] = taker;
    const last = inn.events[inn.events.length - 1];
    lastBall[idx] = last ? { batter: last.batter, runs: last.runs } : null;

    const teamBatRuns = sum.batting.reduce((a, b) => a + b.runs, 0);
    const teamBalls = sum.batting.reduce((a, b) => a + b.balls, 0);
    for (const b of sum.batting) {
      if (b.balls === 0 && !b.out) continue; // at the crease but never faced
      get(b.name, inn.battingTeamId).batting += battingPoints({
        runs: b.runs,
        balls: b.balls,
        teamRuns: sum.runs,
        teamBatRuns,
        teamBalls,
        pressureRuns: pressureRuns.get(b.name) ?? 0,
      });
    }
    for (const b of sum.bowling) {
      const w = bowlerWickets.get(b.name) ?? { values: [], stands: [] };
      get(b.name, inn.bowlingTeamId).bowling += bowlingPoints({
        wicketValues: w.values,
        partnerships: w.stands,
        maidens: b.maidens,
        balls: b.balls,
        runs: b.runs,
        matchRunsPerBall,
      });
    }
  });

  const players = [...out.values()];
  const winner = match.status === "completed" && !match.result?.noResult ? match.result?.winnerTeamId ?? null : null;

  const [first, second] = sums;
  const chaseInnings = match.innings[1];
  if (winner && first && second && chaseInnings) {
    const chasedDown = chaseInnings.battingTeamId === winner;
    const close = chasedDown ? maxBalls - second.legalBalls <= 6 : first.runs - second.runs <= 10;
    const share = close ? 0.5 : 0.25;
    for (const r of players) {
      if (r.teamId !== winner) continue;
      const own = r.batting + r.bowling + r.fielding;
      if (own > 0) r.impact += own * share;
    }
    if (chasedDown) {
      const last = lastBall[1];
      if (last && last.runs > 0) get(last.batter, winner).impact += 1;
    } else {
      const taker = lastWicketTaker[1];
      if (second.closed && taker && chaseInnings.events.at(-1)?.wicket) get(taker, winner).impact += 1;
    }
  }

  if (match.status === "completed" && players.length) {
    const winners = players.filter((r) => r.teamId === winner);
    const best = (winners.length ? winners : players).reduce((a, b) =>
      b.batting + b.bowling + b.fielding > a.batting + a.bowling + a.fielding ? b : a,
    );
    best.playerOfMatch = true;
    best.impact += 1;
  }

  for (const r of players) r.total = r.batting + r.bowling + r.fielding + r.impact;
  return players.sort((a, b) => b.total - a.total);
}

export interface MatchAward {
  key: "mvp" | "batter" | "bowler" | "fielder";
  title: string;
  name: string;
  teamId: string;
  /** What they did, e.g. "31 (19)" or "2/13 (2.0 ov)". */
  detail: string;
}

/**
 * Awards for a finished match: the MVP is the player of the match (highest batting + bowling +
 * fielding points on the winning side); the others have the most points for that skill, from
 * either side. Empty until the match has a
 * result with both innings scored. An award nobody earned (e.g. no catches) is left out.
 */
export function matchAwards(match: Match): MatchAward[] {
  if (match.status !== "completed" || match.result?.noResult || match.innings.length < 2) return [];
  const ratings = matchRatings(match);
  const sums = match.innings.map(summarizeInnings);
  const bat = (name: string) => sums.flatMap((s) => s.batting).find((b) => b.name === name);
  const bowl = (name: string) => sums.flatMap((s) => s.bowling).find((b) => b.name === name);

  const batDetail = (name: string) => {
    const b = bat(name);
    return b && (b.balls > 0 || b.out) ? `${b.runs}${b.out ? "" : "*"} (${b.balls})` : "";
  };
  const bowlDetail = (name: string) => {
    const b = bowl(name);
    return b ? `${b.wickets}/${b.runs} (${Math.floor(b.balls / 6)}.${b.balls % 6} ov)` : "";
  };
  const fieldDetail = (name: string) => {
    const count = { caught: 0, stumped: 0, "run out": 0 };
    for (const { wicket: w, bowler } of match.innings.flatMap((i) => i.events)) {
      if (!w || (w.kind !== "caught" && w.kind !== "stumped" && w.kind !== "run out")) continue;
      // Caught & bowled: no fielder recorded, so the bowler took the catch.
      if ((w.fielder || (w.kind === "caught" ? bowler : null)) === name) count[w.kind] += 1;
    }
    const say = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
    return [say(count.caught, "catch", "catches"), say(count.stumped, "stumping", "stumpings"), say(count["run out"], "run out", "run outs")]
      .filter(Boolean)
      .join(", ");
  };

  const top = (points: (r: MatchRating) => number, eligible: (r: MatchRating) => boolean) =>
    ratings.filter(eligible).sort((a, b) => points(b) - points(a))[0];

  const awards: MatchAward[] = [];
  const add = (key: MatchAward["key"], title: string, r: MatchRating | undefined, detail: (name: string) => string) => {
    if (r) awards.push({ key, title, name: r.name, teamId: r.teamId, detail: detail(r.name) });
  };
  add("mvp", "MVP", ratings.find((r) => r.playerOfMatch), (n) => [batDetail(n), bowlDetail(n), fieldDetail(n)].filter(Boolean).join(" · "));
  add("batter", "Best batter", top((r) => r.batting, (r) => (bat(r.name)?.runs ?? 0) > 0), batDetail);
  add("bowler", "Best bowler", top((r) => r.bowling, (r) => (bowl(r.name)?.balls ?? 0) > 0), bowlDetail);
  add("fielder", "Best fielder", top((r) => r.fielding, (r) => r.fielding > 0), fieldDetail);
  return awards;
}

function blank(name: string): PlayerStats {
  return {
    name, matches: 0, innings: 0, runs: 0, balls: 0, fours: 0, sixes: 0, highScore: 0, notOuts: 0, outs: 0,
    thirties: 0, fifties: 0, ballsBowled: 0, runsConceded: 0, wickets: 0, maidens: 0, best: null,
    catches: 0, stumpings: 0, runOuts: 0, playerOfMatch: 0,
    batting: 0, bowling: 0, fielding: 0, impact: 0, rating: 0,
  };
}

/**
 * Season stats for every player who has appeared in a started match, best rating first.
 * League matches only: the semi-final and final would give some teams' players extra matches.
 */
export function computePlayerStats(matches: Match[]): PlayerStats[] {
  const stats = new Map<string, PlayerStats>();
  const get = (name: string) => {
    let s = stats.get(name);
    if (!s) stats.set(name, (s = blank(name)));
    return s;
  };

  for (const match of matches) {
    if (match.stage !== "league" || match.innings.length === 0) continue;
    const played = new Set<string>();

    for (const inn of match.innings) {
      const sum = summarizeInnings(inn);

      for (const b of sum.batting) {
        const p = get(b.name);
        played.add(b.name);
        if (b.balls === 0 && !b.out) continue; // at the crease but never faced
        p.innings += 1;
        p.runs += b.runs;
        p.balls += b.balls;
        p.fours += b.fours;
        p.sixes += b.sixes;
        p.highScore = Math.max(p.highScore, b.runs);
        if (b.out) p.outs += 1;
        else p.notOuts += 1;
        if (b.runs >= 50) p.fifties += 1;
        else if (b.runs >= 30) p.thirties += 1;
      }

      for (const bw of sum.bowling) {
        const p = get(bw.name);
        played.add(bw.name);
        p.ballsBowled += bw.balls;
        p.runsConceded += bw.runs;
        p.wickets += bw.wickets;
        p.maidens += bw.maidens;
        if (!p.best || bw.wickets > p.best.wickets || (bw.wickets === p.best.wickets && bw.runs < p.best.runs)) {
          p.best = { wickets: bw.wickets, runs: bw.runs };
        }
      }

      for (const e of inn.events) {
        const w = e.wicket;
        if (!w) continue;
        const catcher = w.fielder || (w.kind === "caught" ? e.bowler : null);
        if (!catcher) continue;
        const f = get(catcher);
        played.add(catcher);
        if (w.kind === "caught") f.catches += 1;
        else if (w.kind === "stumped") f.stumpings += 1;
        else if (w.kind === "run out") f.runOuts += 1;
      }
    }

    for (const name of played) get(name).matches += 1;

    for (const r of matchRatings(match)) {
      const p = get(r.name);
      p.batting += r.batting;
      p.bowling += r.bowling;
      p.fielding += r.fielding;
      p.impact += r.impact;
      if (r.playerOfMatch) p.playerOfMatch += 1;
    }
  }

  for (const p of stats.values()) {
    p.batting = r1(p.batting);
    p.bowling = r1(p.bowling);
    p.fielding = r1(p.fielding);
    p.impact = r1(p.impact);
    p.rating = r1(p.batting + p.bowling + p.fielding + p.impact);
  }

  return [...stats.values()].sort((a, b) => b.rating - a.rating || b.runs - a.runs || a.name.localeCompare(b.name));
}
