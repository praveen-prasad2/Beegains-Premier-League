import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { TeamsGrid } from "@/components/sections/teams-grid";
import { getTeams } from "@/lib/data";

export const metadata: Metadata = { title: "Teams" };
export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const teams = await getTeams();
  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Teams" />
      <TeamsGrid teams={teams} />
    </div>
  );
}
