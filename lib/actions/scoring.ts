"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { COLLECTIONS, db, fromDoc, fromDocs, withTransaction } from "@/lib/db";
import { AuthError, requireAdmin } from "@/lib/session";
import { ballSchema, type BallInput } from "@/lib/schemas";
import { decideResult, summarizeInnings, validateBall } from "@/lib/scoring";
import { SEASON } from "@/lib/season";
import { errorMessage } from "@/lib/utils";
import type { ActionResult, BallEvent, Match, Team } from "@/types";

class Rejected extends Error {}

async function run(fn: () => Promise<string>): Promise<ActionResult> {
  try {
    return { ok: true, message: await fn() };
  } catch (err) {
    if (err instanceof Rejected || err instanceof AuthError) return { ok: false, error: err.message };
    if (err && typeof err === "object" && "issues" in err) return { ok: false, error: "Please check the ball details." };
    console.error("[scoring]", err);
    return { ok: false, error: errorMessage(err) };
  }
}

type Doc = { _id: string; [key: string]: unknown };

/** Read-modify-write a match inside a transaction. */
async function updateMatch(id: string, change: (m: Match) => Partial<Omit<Match, "id">>) {
  await withTransaction(async (session, d) => {
    const matches = d.collection<Doc>(COLLECTIONS.matches);
    const match = fromDoc<Match>(await matches.findOne({ _id: id }, { session }));
    if (!match) throw new Rejected("Match not found.");
    await matches.updateOne({ _id: id }, { $set: change(match) }, { session });
  });
  revalidatePath("/", "layout");
}

const currentInnings = (m: Match) => {
  const inn = m.innings[m.innings.length - 1];
  return inn && !inn.closed ? inn : null;
};

export async function startInnings(matchId: string, battingTeamId: string) {
  return run(async () => {
    await requireAdmin();
    await updateMatch(matchId, (m) => {
      if (m.status === "completed" || m.status === "abandoned") throw new Rejected("This match is over.");
      if (!m.homeTeamId || !m.awayTeamId) throw new Rejected("Set both teams on the fixture first.");
      if (currentInnings(m)) throw new Rejected("End the current innings first.");
      if (m.innings.length >= 2) throw new Rejected("Both innings are done. Complete the match.");
      if (battingTeamId !== m.homeTeamId && battingTeamId !== m.awayTeamId) throw new Rejected("Pick one of the two teams.");
      if (m.innings[0]?.battingTeamId === battingTeamId) throw new Rejected("That team has already batted.");
      const bowlingTeamId = battingTeamId === m.homeTeamId ? m.awayTeamId : m.homeTeamId;
      return {
        status: "live",
        innings: [...m.innings, { battingTeamId, bowlingTeamId, events: [], closed: false }],
      };
    });
    return "Innings started.";
  });
}

/** Who will face the next ball, as worked out by the scorer's console. */
export interface Crease {
  striker: string | null;
  nonStriker: string | null;
  bowler: string | null;
}

const rulesOf = (m: Match) => ({
  oversPerInnings: m.oversPerInnings,
  maxOversPerBowler: m.maxOversPerBowler ?? SEASON.maxOversPerBowler,
});

export async function recordBall(matchId: string, input: BallInput, after?: Crease) {
  return run(async () => {
    await requireAdmin();
    const ball = ballSchema.parse(input);
    let note = "Ball recorded.";
    await updateMatch(matchId, (m) => {
      const inn = currentInnings(m);
      if (!inn) throw new Rejected("Start an innings first.");
      const lawError = validateBall(rulesOf(m), inn, {
        ...ball,
        wicket: ball.wicket ? { ...ball.wicket, kind: ball.wicket.kind as NonNullable<BallEvent["wicket"]>["kind"] } : null,
      });
      if (lawError) throw new Rejected(lawError);
      const event: BallEvent = {
        id: randomUUID(),
        batter: ball.batter,
        bowler: ball.bowler,
        runs: ball.runs,
        extra: ball.extra,
        extraRuns: ball.extraRuns,
        wicket: ball.wicket
          ? {
              kind: ball.wicket.kind as NonNullable<BallEvent["wicket"]>["kind"],
              playerOut: ball.wicket.playerOut,
              ...(ball.wicket.fielder ? { fielder: ball.wicket.fielder } : {}),
            }
          : null,
        at: Date.now(),
        ...(ball.nonStriker ? { nonStriker: ball.nonStriker } : {}),
      };
      const updated = {
        ...inn,
        events: [...inn.events, event],
        striker: after?.striker ?? null,
        nonStriker: after?.nonStriker ?? null,
        bowler: after?.bowler ?? null,
      };

      // Close the innings automatically: overs done, all out, or target reached.
      const s = summarizeInnings(updated);
      const target = m.innings.length === 2 ? summarizeInnings(m.innings[0]!).runs + 1 : null;
      if (s.legalBalls >= m.oversPerInnings * 6 || s.wickets >= SEASON.wicketsPerInnings || (target !== null && s.runs >= target)) {
        updated.closed = true;
        note = m.innings.length === 2 ? "Innings over. Complete the match to post the result." : "Innings over.";
      }
      return { innings: [...m.innings.slice(0, -1), updated] };
    });
    return note;
  });
}

export async function undoBall(matchId: string) {
  return run(async () => {
    await requireAdmin();
    await updateMatch(matchId, (m) => {
      if (m.status === "completed" || m.status === "abandoned") throw new Rejected("This match is over.");
      const inn = m.innings[m.innings.length - 1];
      if (!inn || inn.events.length === 0) throw new Rejected("There is no ball to undo.");
      const removed = inn.events[inn.events.length - 1]!;
      return {
        innings: [
          ...m.innings.slice(0, -1),
          {
            ...inn,
            events: inn.events.slice(0, -1),
            closed: false,
            // Put the crease back as it was for that ball.
            striker: removed.batter,
            nonStriker: removed.nonStriker ?? null,
            bowler: removed.bowler,
          },
        ],
      };
    });
    return "Last ball removed.";
  });
}

export async function endInnings(matchId: string) {
  return run(async () => {
    await requireAdmin();
    await updateMatch(matchId, (m) => {
      const inn = currentInnings(m);
      if (!inn) throw new Rejected("No innings in progress.");
      return { innings: [...m.innings.slice(0, -1), { ...inn, closed: true }] };
    });
    return "Innings closed.";
  });
}

export async function completeMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const teams = fromDocs<Team>(await (await db()).collection(COLLECTIONS.teams).find({}).toArray());
    let text = "";
    await updateMatch(matchId, (m) => {
      if (m.innings.length < 2) throw new Rejected("Both teams need to bat. Use 'No result' if the match was abandoned.");
      const result = decideResult(m, teams);
      text = result.text;
      return {
        status: "completed",
        innings: m.innings.map((i) => ({ ...i, closed: true })),
        result,
      };
    });
    return `Result: ${text}. The points table is updated.`;
  });
}

export async function abandonMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    await updateMatch(matchId, () => ({
      status: "abandoned",
      result: { winnerTeamId: null, text: "No result", noResult: true },
    }));
    return "Match marked as no result.";
  });
}

/** Undo a completion or abandonment (e.g. a mis-click). */
export async function reopenMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    await updateMatch(matchId, (m) => ({ status: m.innings.length ? "live" : "upcoming", result: null }));
    return "Match reopened.";
  });
}

/** Update who is at the crease (e.g. a new batter after a wicket) so the live screen shows it. */
export async function setCrease(matchId: string, crease: Crease) {
  return run(async () => {
    await requireAdmin();
    const clean = (v: string | null) => (v ? String(v).trim().slice(0, 60) || null : null);
    await updateMatch(matchId, (m) => {
      const inn = currentInnings(m);
      if (!inn) throw new Rejected("No innings in progress.");
      return {
        innings: [
          ...m.innings.slice(0, -1),
          { ...inn, striker: clean(crease.striker), nonStriker: clean(crease.nonStriker), bowler: clean(crease.bowler) },
        ],
      };
    });
    return "Live screen updated.";
  });
}
