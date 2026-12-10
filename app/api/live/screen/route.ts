import { NextResponse } from "next/server";
import { getScreenData } from "@/lib/screen";

export const dynamic = "force-dynamic";

/** Polled by the /live big-screen display. */
export async function GET() {
  return NextResponse.json(await getScreenData(), { headers: { "Cache-Control": "no-store" } });
}
