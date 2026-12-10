import type { Metadata } from "next";
import { LiveScreen } from "@/components/live/live-screen";
import { getScreenData } from "@/lib/screen";

export const metadata: Metadata = { title: "Live Score" };
export const dynamic = "force-dynamic";

/** Big-screen scoreboard: open on the TV/projector and press the full-screen button. */
export default async function LivePage() {
  return <LiveScreen initial={await getScreenData()} />;
}
