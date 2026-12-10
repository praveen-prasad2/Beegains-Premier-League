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
      <h1 className="mb-6 font-heading text-5xl text-white">Run the auction</h1>
      <AuctionRoom
        initial={{ state, players, teams }}
        viewer={{ uid: user.uid, role: user.role, teamId: user.teamId, displayName: user.displayName }}
        showSettings
      />
    </div>
  );
}
