import { NextResponse, type NextRequest } from "next/server";
import { getMatch, getMatches } from "@/lib/data";

export const dynamic = "force-dynamic";

/** ?id=<matchId> returns that match; ?live=1 returns the live match (or null). */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  const match = id ? await getMatch(id) : ((await getMatches()).find((m) => m.status === "live") ?? null);
  if (id && !match) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(match, { headers: { "Cache-Control": "no-store" } });
}
