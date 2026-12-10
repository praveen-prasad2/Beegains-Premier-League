import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { TeamListDownload } from "@/components/sections/team-list-download";
import { TeamsGrid } from "@/components/sections/teams-grid";
import { getPlayers, getTeams } from "@/lib/data";

export const metadata: Metadata = { title: "Teams" };
export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const [teams, players] = await Promise.all([getTeams(), getPlayers()]);
  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Teams">
        <TeamListDownload teams={teams} players={players} />
      </SectionHeading>
      <TeamsGrid teams={teams} players={players} />
    </div>
  );
}
