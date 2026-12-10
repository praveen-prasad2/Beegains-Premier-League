import type { Match, Team } from "@/types";
import { summarizeInnings } from "@/lib/scoring";

export type Side = "home" | "away";

export function sideTeam(match: Match, side: Side, teams: Map<string, Team>): Team | null {
  const id = side === "home" ? match.homeTeamId : match.awayTeamId;
  return id ? teams.get(id) ?? null : null;
}

/** Team name, or the placeholder ("1st") / "TBC" when not decided. */
export function sideName(match: Match, side: Side, teams: Map<string, Team>): string {
  const team = sideTeam(match, side, teams);
  if (team) return team.name;
  return (side === "home" ? match.homePlaceholder : match.awayPlaceholder) || "TBC";
}

/** "84/3" and "(9.2 ov)" for the side, or null if it hasn't batted. */
export function sideScore(match: Match, side: Side): { score: string; overs: string } | null {
  const id = side === "home" ? match.homeTeamId : match.awayTeamId;
  const inn = match.innings.find((i) => i.battingTeamId === id);
  if (!inn) return null;
  const s = summarizeInnings(inn);
  return { score: `${s.runs}/${s.wickets}`, overs: `${s.overs} ov` };
}

export const STATUS_LABEL: Record<Match["status"], string> = {
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
  abandoned: "No result",
};
