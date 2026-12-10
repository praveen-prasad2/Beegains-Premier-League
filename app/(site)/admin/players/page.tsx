import { PlayersManager } from "@/components/admin/players-manager";
import { getPlayers, getTeams } from "@/lib/data";

export default async function AdminPlayersPage() {
  const [players, teams] = await Promise.all([getPlayers(), getTeams()]);
  return (
    <div>
      <h1 className="mb-6 font-heading text-5xl text-white">Players</h1>
      <PlayersManager players={players} teams={teams} />
    </div>
  );
}
