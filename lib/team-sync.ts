import "server-only";
import type { ClientSession, Db } from "mongodb";
import { recomputeTeams } from "@/lib/auction";
import { COLLECTIONS, fromDocs } from "@/lib/db";
import type { Player, Team } from "@/types";

type Doc = { _id: string; [key: string]: unknown };

/** Recompute every team's spend and squad from the players (after resets or manual edits). */
export async function syncTeams(d: Db, session?: ClientSession) {
  const players = fromDocs<Player>(await d.collection<Doc>(COLLECTIONS.players).find({}, { session }).toArray());
  const teams = fromDocs<Team>(await d.collection<Doc>(COLLECTIONS.teams).find({}, { session }).toArray());
  for (const t of recomputeTeams(teams, players)) {
    await d
      .collection<Doc>(COLLECTIONS.teams)
      .updateOne({ _id: t.id }, { $set: { spent: t.spent, playerIds: t.playerIds } }, { session });
  }
}
