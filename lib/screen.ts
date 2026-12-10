import "server-only";
import { getMatches, getTeams } from "@/lib/data";
import { computePointsTable } from "@/lib/points";
import type { Match, Team } from "@/types";

export interface ScreenData {
  live: Match | null;
  /** Most recent finished match, shown when nothing is live. */
  recent: Match | null;
  next: Match | null;
  teams: Team[];
  table: { teamId: string; played: number; won: number; lost: number; noResult: number; points: number; nrr: number }[];
}

export async function getScreenData(): Promise<ScreenData> {
  const [matches, teams] = await Promise.all([getMatches(), getTeams()]);
  const finished = matches.filter((m) => m.status === "completed" || m.status === "abandoned");
  return {
    live: matches.find((m) => m.status === "live") ?? null,
    recent: finished[finished.length - 1] ?? null,
    next: matches.find((m) => m.status === "upcoming") ?? null,
    teams,
    table: computePointsTable(teams, matches).map(({ team, played, won, lost, noResult, points, nrr }) => ({
      teamId: team.id,
      played,
      won,
      lost,
      noResult,
      points,
      nrr,
    })),
  };
}
