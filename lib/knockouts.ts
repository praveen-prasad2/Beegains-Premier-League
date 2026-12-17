/**
 * Playoff format: after the league, the top two teams in the points table play the Final.
 *
 * Pure function: given every match, returns the team changes the Final needs.
 * The scoring actions apply them after a result is posted, changed or
 * reopened. A Final that has already started is never touched.
 */
import { computePointsTable } from "@/lib/points";
import type { Match, Team } from "@/types";

export type KnockoutUpdate = { id: string; homeTeamId: string | null; awayTeamId: string | null };

const finished = (m: Match) => m.status === "completed" || m.status === "abandoned";
const notStarted = (m: Match) => m.status === "upcoming" && m.innings.length === 0;

export function resolveKnockouts(teams: Team[], matches: Match[]): KnockoutUpdate[] {
  const league = matches.filter((m) => m.stage === "league");
  const final = matches.find((m) => m.stage === "final");
  if (!final || !notStarted(final)) return [];

  const leagueDone = league.length > 0 && league.every(finished);
  const table = leagueDone ? computePointsTable(teams, matches) : [];
  const homeTeamId = table[0]?.team.id ?? null;
  const awayTeamId = table[1]?.team.id ?? null;
  if (final.homeTeamId === homeTeamId && final.awayTeamId === awayTeamId) return [];
  return [{ id: final.id, homeTeamId, awayTeamId }];
}
