import { NextResponse } from "next/server";
import { getAuctionState, getPlayers, getTeams } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Polled by the auction room about once a second. */
export async function GET() {
  const [state, players, teams] = await Promise.all([getAuctionState(), getPlayers(), getTeams()]);
  return NextResponse.json({ state, players, teams }, { headers: { "Cache-Control": "no-store" } });
}
