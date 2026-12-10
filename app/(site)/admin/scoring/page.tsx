import { MatchAdminList } from "@/components/admin/match-admin-list";
import { PageHeader } from "@/components/admin/page-header";
import { getMatches, getTeams } from "@/lib/data";

export default async function AdminScoringPage() {
  const [matches, teams] = await Promise.all([getMatches(), getTeams()]);
  return (
    <div>
      <PageHeader
        title="Scoring"
        description="Pick a match to score it ball by ball, or post a quick result. The scorecard, points table and live screen update for everyone."
      />
      <MatchAdminList matches={matches} teams={teams} />
    </div>
  );
}
