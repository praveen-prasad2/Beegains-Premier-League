import { PageHeader } from "@/components/admin/page-header";
import { PlayersManager } from "@/components/admin/players-manager";
import { getPlayers, getTeams } from "@/lib/data";

export default async function AdminPlayersPage() {
  const [players, teams] = await Promise.all([getPlayers(), getTeams()]);
  return (
    <div>
      <PageHeader title="Players" description="The auction pool: draws, base prices, photos and icon players. Fix a squad by hand here if needed." />
      <PlayersManager players={players} teams={teams} />
    </div>
  );
}
