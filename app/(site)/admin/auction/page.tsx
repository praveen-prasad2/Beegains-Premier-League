import { PageHeader } from "@/components/admin/page-header";
import { AuctionRoom } from "@/components/auction/auction-room";
import { getAuctionState, getPlayers, getTeams } from "@/lib/data";
import { requireAdminPage } from "@/lib/session";

export default async function AdminAuctionPage() {
  const [user, state, players, teams] = await Promise.all([
    requireAdminPage("/admin/auction"),
    getAuctionState(),
    getPlayers(),
    getTeams(),
  ]);
  return (
    <div>
      <PageHeader title="Auction" description="Start the auction, take bids for every team, and sell or skip each player. Settings and reset are at the bottom." />
      <AuctionRoom
        initial={{ state, players, teams }}
        viewer={{ uid: user.uid, role: user.role, teamId: user.teamId, displayName: user.displayName }}
        showSettings
      />
    </div>
  );
}
