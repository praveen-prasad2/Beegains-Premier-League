/**
 * Playoff format: after the league, 1st goes straight to the Final; 2nd and
 * 3rd play the Semi-final, and its winner meets 1st in the Final.
 *
 * Pure function: given every match, returns the team changes the knockout
 * fixtures need. The scoring actions apply them after a result is posted,
 * changed or reopened. A knockout that has already started is never touched.
 */
import { computePointsTable } from "@/lib/points";
import type { Match, Team } from "@/types";

export type KnockoutUpdate = { id: string; homeTeamId: string | null; awayTeamId: string | null };

const finished = (m: Match) => m.status === "completed" || m.status === "abandoned";
const notStarted = (m: Match) => m.status === "upcoming" && m.innings.length === 0;

/** Who goes through from a finished semi-final. Tie or no result: the higher-placed team (home, 2nd). */
export function semiWinner(semi: Match): string | null {
  if (!finished(semi)) return null;
  return semi.result?.winnerTeamId ?? semi.homeTeamId;
}

export function resolveKnockouts(teams: Team[], matches: Match[]): KnockoutUpdate[] {
  const league = matches.filter((m) => m.stage === "league");
  const semi = matches.find((m) => m.stage === "semi") ?? null;
  const final = matches.find((m) => m.stage === "final") ?? null;

  const leagueDone = league.length > 0 && league.every(finished);
  const table = leagueDone ? computePointsTable(teams, matches) : [];
  const [first, second, third] = table.map((r) => r.team.id);

  const updates: KnockoutUpdate[] = [];
  const set = (m: Match | null, home: string | null, away: string | null) => {
    if (!m || !notStarted(m)) return;
    if (m.homeTeamId === home && m.awayTeamId === away) return;
    updates.push({ id: m.id, homeTeamId: home, awayTeamId: away });
  };

  set(semi, second ?? null, third ?? null);
  const semiDone = semi && leagueDone ? semiWinner(semi) : null;
  set(final, first ?? null, semiDone);
  return updates;
}
