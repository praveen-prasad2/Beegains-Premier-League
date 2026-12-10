import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { AuctionRoom } from "@/components/auction/auction-room";
import { getAuctionState, getPlayers, getTeams } from "@/lib/data";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "Player Auction" };
export const dynamic = "force-dynamic";

export default async function AuctionPage() {
  const [state, players, teams, user] = await Promise.all([
    getAuctionState(),
    getPlayers(),
    getTeams(),
    getSessionUser(),
  ]);
  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Player Auction" />
      <AuctionRoom
        initial={{ state, players, teams }}
        viewer={user ? { uid: user.uid, role: user.role, teamId: user.teamId, displayName: user.displayName } : null}
      />
    </div>
  );
}
