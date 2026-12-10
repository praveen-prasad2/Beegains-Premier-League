import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { PlayersGallery } from "@/components/sections/players-gallery";
import { getPlayers, getTeams } from "@/lib/data";

export const metadata: Metadata = { title: "Players" };
export const dynamic = "force-dynamic";

export default async function PlayersPage() {
  const [players, teams] = await Promise.all([getPlayers(), getTeams()]);
  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Players" />
      <PlayersGallery players={players} teams={teams} />
    </div>
  );
}
