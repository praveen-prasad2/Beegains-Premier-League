import { PageHeader } from "@/components/admin/page-header";
import { FixturesManager } from "@/components/admin/fixtures-manager";
import { getMatches, getTeams } from "@/lib/data";

export default async function AdminFixturesPage() {
  const [matches, teams] = await Promise.all([getMatches(), getTeams()]);
  return (
    <div>
      <PageHeader title="Fixtures" description="Dates, venues, teams and overs for every match. The Final teams fill in by themselves from the points table." />
      <FixturesManager matches={matches} teams={teams} />
    </div>
  );
}
