import { TeamsManager } from "@/components/admin/teams-manager";
import { getTeams } from "@/lib/data";

export default async function AdminTeamsPage() {
  const teams = await getTeams();
  return (
    <div>
      <h1 className="mb-6 font-heading text-5xl text-white">Teams</h1>
      <TeamsManager teams={teams} />
    </div>
  );
}
