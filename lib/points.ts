/**
 * Points table, derived from league matches every time it is read, so it
 * updates the moment a match is marked completed or abandoned.
 *
 * Win 2 pts · Tie / No result 1 pt each · Loss 0.
 * NRR = (runs scored / overs faced) − (runs conceded / overs bowled).
 * A side bowled out counts as having faced its full quota of overs.
 */
import type { Match, Team } from "@/types";
import { summarizeInnings } from "@/lib/scoring";
import { SEASON } from "@/lib/season";

export interface PointsRow {
  team: Team;
  played: number;
  won: number;
  lost: number;
  noResult: number;
  points: number;
  nrr: number;
  runsFor: number;
  ballsFaced: number;
  runsAgainst: number;
  ballsBowled: number;
}

export function computePointsTable(teams: Team[], matches: Match[]): PointsRow[] {
  const rows = new Map<string, PointsRow>(
    teams.map((team) => [
      team.id,
      { team, played: 0, won: 0, lost: 0, noResult: 0, points: 0, nrr: 0, runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0 },
    ]),
  );

  for (const m of matches) {
    if (m.stage !== "league") continue;
    if (m.status !== "completed" && m.status !== "abandoned") continue;
    if (!m.homeTeamId || !m.awayTeamId) continue;
    const home = rows.get(m.homeTeamId);
    const away = rows.get(m.awayTeamId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;

    const winner = m.result?.winnerTeamId ?? null;
    if (m.status === "abandoned" || !m.result || m.result.noResult || winner === null) {
      // No result or tie: one point each, and an abandoned match does not count towards NRR.
      home.noResult += 1;
      away.noResult += 1;
      home.points += 1;
      away.points += 1;
      if (m.status === "abandoned" || m.result?.noResult) continue;
    } else {
      const [w, l] = winner === home.team.id ? [home, away] : [away, home];
      w.won += 1;
      w.points += 2;
      l.lost += 1;
    }

    const quota = m.oversPerInnings * 6;
    for (const inn of m.innings) {
      const s = summarizeInnings(inn);
      const allOut = s.wickets >= SEASON.wicketsPerInnings;
      const balls = allOut ? quota : s.legalBalls;
      const bat = rows.get(s.battingTeamId);
      const bowl = rows.get(s.bowlingTeamId);
      if (bat) {
        bat.runsFor += s.runs;
        bat.ballsFaced += balls;
      }
      if (bowl) {
        bowl.runsAgainst += s.runs;
        bowl.ballsBowled += balls;
      }
    }
  }

  for (const row of rows.values()) {
    const forRate = row.ballsFaced ? row.runsFor / (row.ballsFaced / 6) : 0;
    const againstRate = row.ballsBowled ? row.runsAgainst / (row.ballsBowled / 6) : 0;
    row.nrr = row.ballsFaced || row.ballsBowled ? forRate - againstRate : 0;
  }

  return [...rows.values()].sort(
    (a, b) => b.points - a.points || b.nrr - a.nrr || a.team.name.localeCompare(b.team.name),
  );
}

export function formatNrr(nrr: number): string {
  const fixed = nrr.toFixed(3);
  return nrr > 0 ? `+${fixed}` : fixed === "-0.000" ? "0.000" : fixed;
}
