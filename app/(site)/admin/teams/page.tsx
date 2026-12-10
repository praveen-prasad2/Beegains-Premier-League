import { PageHeader } from "@/components/admin/page-header";
import { TeamsManager } from "@/components/admin/teams-manager";
import { getTeams } from "@/lib/data";

export default async function AdminTeamsPage() {
  const teams = await getTeams();
  return (
    <div>
      <PageHeader title="Teams" description="Names, colours, captains and purses. Squads fill in from the auction." />
      <TeamsManager teams={teams} />
    </div>
  );
}
