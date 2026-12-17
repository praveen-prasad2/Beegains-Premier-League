import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { PointsTableView } from "@/components/match/points-table-view";
import { getMatches, getTeams } from "@/lib/data";
import { computePointsTable } from "@/lib/points";

export const metadata: Metadata = { title: "Points Table" };
export const dynamic = "force-dynamic";

export default async function PointsTablePage() {
  const [teams, matches] = await Promise.all([getTeams(), getMatches()]);
  const rows = computePointsTable(teams, matches);
  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Points Table" />
      <PointsTableView rows={rows} caption="Season 1 points table" />
      <div className="mt-6 max-w-2xl space-y-2 text-sm text-lilac">
        <p>
          <strong className="text-white">Playoffs:</strong> the top two teams after the league matches play the Final.
        </p>
        <p>Win 2 points · Tie or no result 1 point · Loss 0. League matches only; the Final is not counted.</p>
        <p>
          Sorted by points, then net run rate (NRR): runs scored per over minus runs conceded per over. A side bowled
          out is counted as having faced its full overs.
        </p>
      </div>
    </div>
  );
}
