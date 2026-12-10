import { FixturesManager } from "@/components/admin/fixtures-manager";
import { getMatches, getTeams } from "@/lib/data";

export default async function AdminFixturesPage() {
  const [matches, teams] = await Promise.all([getMatches(), getTeams()]);
  return (
    <div>
      <h1 className="mb-6 font-heading text-5xl text-white">Fixtures</h1>
      <FixturesManager matches={matches} teams={teams} />
    </div>
  );
}
