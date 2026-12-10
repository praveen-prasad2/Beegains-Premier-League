/**
 * Player stats and ratings from the ball-by-ball record of every match.
 *
 * The rating is a fantasy-cricket style points system scaled for 6-over cricket:
 *
 *   Batting   1 per run · +1 per four · +2 per six · +8 for 25 runs · +16 for 50 runs
 *             (instead of +8) · −2 for a duck (out for 0)
 *             Strike rate (min 6 balls): 200+ +6 · 150–199 +4 · below 100 −4
 *   Bowling   25 per wicket (not run outs) · +8 if bowled or lbw · +8 for 2 wickets
 *             · +16 for 3+ wickets (instead of +8) · +12 per maiden
 *             Economy (min 1 over): under 6 +6 · 6–7.99 +4 · 12+ −4
 *   Fielding  8 per catch · 12 per stumping · 6 per run out
 *   Playing   4 per match played
 */
import type { Match } from "@/types";
import { summarizeInnings } from "@/lib/scoring";

export interface PlayerStats {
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
  rating: number;
}

export const strikeRate = (p: PlayerStats) => (p.balls ? (p.runs / p.balls) * 100 : 0);
export const economy = (p: PlayerStats) => (p.ballsBowled ? (p.runsConceded / p.ballsBowled) * 6 : 0);
export const average = (p: PlayerStats) => (p.outs ? p.runs / p.outs : p.runs);

function blank(name: string): PlayerStats {
  return {
    name, matches: 0, innings: 0, runs: 0, balls: 0, fours: 0, sixes: 0, highScore: 0, notOuts: 0, outs: 0,
    thirties: 0, fifties: 0, ballsBowled: 0, runsConceded: 0, wickets: 0, maidens: 0, best: null,
    catches: 0, stumpings: 0, runOuts: 0, rating: 0,
  };
}

export function battingPoints(runs: number, balls: number, fours: number, sixes: number, out: boolean): number {
  let pts = runs + fours + sixes * 2;
  if (runs >= 50) pts += 16;
  else if (runs >= 25) pts += 8;
  if (out && runs === 0) pts -= 2;
  if (balls >= 6) {
    const sr = (runs / balls) * 100;
    if (sr >= 200) pts += 6;
    else if (sr >= 150) pts += 4;
    else if (sr < 100) pts -= 4;
  }
  return pts;
}

export function bowlingPoints(wickets: number, bowledOrLbw: number, maidens: number, balls: number, runs: number): number {
  let pts = wickets * 25 + bowledOrLbw * 8 + maidens * 12;
  if (wickets >= 3) pts += 16;
  else if (wickets >= 2) pts += 8;
  if (balls >= 6) {
    const econ = (runs / balls) * 6;
    if (econ < 6) pts += 6;
    else if (econ < 8) pts += 4;
    else if (econ >= 12) pts -= 4;
  }
  return pts;
}

/** Stats for every player who has appeared in a started match, best rating first. */
export function computePlayerStats(matches: Match[]): PlayerStats[] {
  const stats = new Map<string, PlayerStats>();
  const get = (name: string) => {
    let s = stats.get(name);
    if (!s) stats.set(name, (s = blank(name)));
    return s;
  };

  for (const match of matches) {
    if (match.innings.length === 0) continue;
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
        p.rating += battingPoints(b.runs, b.balls, b.fours, b.sixes, b.out);
      }

      for (const bw of sum.bowling) {
        const p = get(bw.name);
        played.add(bw.name);
        const bowledOrLbw = inn.events.filter(
          (e) => e.bowler === bw.name && (e.wicket?.kind === "bowled" || e.wicket?.kind === "lbw"),
        ).length;
        p.ballsBowled += bw.balls;
        p.runsConceded += bw.runs;
        p.wickets += bw.wickets;
        p.maidens += bw.maidens;
        if (!p.best || bw.wickets > p.best.wickets || (bw.wickets === p.best.wickets && bw.runs < p.best.runs)) {
          p.best = { wickets: bw.wickets, runs: bw.runs };
        }
        p.rating += bowlingPoints(bw.wickets, bowledOrLbw, bw.maidens, bw.balls, bw.runs);
      }

      for (const e of inn.events) {
        const w = e.wicket;
        if (!w?.fielder) continue;
        const f = get(w.fielder);
        played.add(w.fielder);
        if (w.kind === "caught") { f.catches += 1; f.rating += 8; }
        else if (w.kind === "stumped") { f.stumpings += 1; f.rating += 12; }
        else if (w.kind === "run out") { f.runOuts += 1; f.rating += 6; }
      }
      // Caught & bowled: the bowler takes the catch.
      for (const e of inn.events) {
        if (e.wicket?.kind === "caught" && !e.wicket.fielder) {
          const b = get(e.bowler);
          b.catches += 1;
          b.rating += 8;
        }
      }
    }

    for (const name of played) {
      const p = get(name);
      p.matches += 1;
      p.rating += 4;
    }
  }

  return [...stats.values()].sort((a, b) => b.rating - a.rating || b.runs - a.runs || a.name.localeCompare(b.name));
}
