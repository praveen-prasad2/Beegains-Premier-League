"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { COLLECTIONS, db, fromDoc, fromDocs, withTransaction } from "@/lib/db";
import { AuthError, requireAdmin } from "@/lib/session";
import { ballSchema, type BallInput } from "@/lib/schemas";
import { resolveKnockouts } from "@/lib/knockouts";
import { decideResult, summarizeInnings, validateBall } from "@/lib/scoring";
import { SEASON } from "@/lib/season";
import { errorMessage } from "@/lib/utils";
import type { ActionResult, BallEvent, Match, MatchResult, Team } from "@/types";

class Rejected extends Error {}

/**
 * Every scoring action returns the match as saved, so the console redraws
 * from the server's copy at once (no waiting for the next poll).
 */
type ScoringResult = ActionResult<Match>;

async function run(fn: () => Promise<{ message: string; match: Match | null }>): Promise<ScoringResult> {
  try {
    const { message, match } = await fn();
    return { ok: true, message, data: match ?? undefined };
  } catch (err) {
    if (err instanceof Rejected || err instanceof AuthError) return { ok: false, error: err.message };
    if (err && typeof err === "object" && "issues" in err) {
      const first = (err as { issues: { message?: string }[] }).issues[0]?.message;
      return { ok: false, error: first || "Please check the ball details." };
    }
    console.error("[scoring]", err);
    return { ok: false, error: errorMessage(err) };
  }
}

type Doc = { _id: string; [key: string]: unknown };

/** Read-modify-write a match inside a transaction. Returns the saved match. */
async function updateMatch(id: string, change: (m: Match) => Partial<Omit<Match, "id">>): Promise<Match> {
  const saved = await withTransaction(async (session, d) => {
    const matches = d.collection<Doc>(COLLECTIONS.matches);
    const match = fromDoc<Match>(await matches.findOne({ _id: id }, { session }));
    if (!match) throw new Rejected("Match not found.");
    const patch = { ...change(match), updatedAt: Date.now() };
    await matches.updateOne({ _id: id }, { $set: patch }, { session });
    return { ...match, ...patch } as Match;
  });
  revalidatePath("/", "layout");
  return saved;
}

/** Fill the Semi-final and Final teams from the points table and the semi result. */
async function syncKnockouts() {
  await withTransaction(async (session, d) => {
    const matches = d.collection<Doc>(COLLECTIONS.matches);
    const all = fromDocs<Match>(await matches.find({}, { session }).toArray());
    const teams = fromDocs<Team>(await d.collection(COLLECTIONS.teams).find({}, { session }).toArray());
    for (const u of resolveKnockouts(teams, all)) {
      await matches.updateOne(
        { _id: u.id },
        { $set: { homeTeamId: u.homeTeamId, awayTeamId: u.awayTeamId, updatedAt: Date.now() } },
        { session },
      );
    }
  });
  revalidatePath("/", "layout");
}

const loadTeams = async () => fromDocs<Team>(await (await db()).collection(COLLECTIONS.teams).find({}).toArray());

const isOver = (m: Match) => m.status === "completed" || m.status === "abandoned";

const currentInnings = (m: Match) => {
  const inn = m.innings[m.innings.length - 1];
  return inn && !inn.closed ? inn : null;
};

// ---------------------------------------------------------------- innings

export async function startInnings(matchId: string, battingTeamId: string) {
  return run(async () => {
    await requireAdmin();
    const match = await updateMatch(matchId, (m) => {
      if (isOver(m)) throw new Rejected("This match is over. Reopen it first.");
      if (!m.homeTeamId || !m.awayTeamId) throw new Rejected("Set both teams on the fixture first.");
      if (currentInnings(m)) throw new Rejected("End the current innings first.");
      if (m.innings.length >= 2) throw new Rejected("Both innings are done. Confirm the result.");
      if (battingTeamId !== m.homeTeamId && battingTeamId !== m.awayTeamId) throw new Rejected("Pick one of the two teams.");
      if (m.innings[0]?.battingTeamId === battingTeamId) throw new Rejected("That team has already batted.");
      const bowlingTeamId = battingTeamId === m.homeTeamId ? m.awayTeamId : m.homeTeamId;
      return {
        status: "live",
        result: null,
        innings: [...m.innings, { battingTeamId, bowlingTeamId, events: [], closed: false, striker: null, nonStriker: null, bowler: null }],
      };
    });
    return { message: match.innings.length === 1 ? "First innings started." : "Second innings started.", match };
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
    let message = "Ball recorded.";
    const match = await updateMatch(matchId, (m) => {
      if (isOver(m)) throw new Rejected("This match is over. Reopen it first.");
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
        message = m.innings.length === 2 ? "Innings over. Check the result and confirm it." : "Innings over. Start the second innings.";
      }
      return { status: "live", innings: [...m.innings.slice(0, -1), updated] };
    });
    return { message, match };
  });
}

export async function undoBall(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const match = await updateMatch(matchId, (m) => {
      if (isOver(m)) throw new Rejected("This match is over. Reopen it first.");
      const inn = m.innings[m.innings.length - 1];
      if (!inn) throw new Rejected("There is no ball to undo.");
      // An innings with no balls yet: undo starting it.
      if (inn.events.length === 0) {
        const innings = m.innings.slice(0, -1);
        return { innings, status: innings.length ? "live" : "upcoming" };
      }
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
    return { message: "Last ball removed.", match };
  });
}

export async function endInnings(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const match = await updateMatch(matchId, (m) => {
      const inn = currentInnings(m);
      if (!inn) throw new Rejected("No innings in progress.");
      return { innings: [...m.innings.slice(0, -1), { ...inn, closed: true }] };
    });
    return { message: "Innings closed.", match };
  });
}

/** Update who is at the crease (e.g. a new batter after a wicket) so the live screen shows it. */
export async function setCrease(matchId: string, crease: Crease) {
  return run(async () => {
    await requireAdmin();
    const clean = (v: string | null) => (v ? String(v).trim().slice(0, 60) || null : null);
    const match = await updateMatch(matchId, (m) => {
      const inn = currentInnings(m);
      if (!inn) throw new Rejected("No innings in progress.");
      return {
        innings: [
          ...m.innings.slice(0, -1),
          { ...inn, striker: clean(crease.striker), nonStriker: clean(crease.nonStriker), bowler: clean(crease.bowler) },
        ],
      };
    });
    return { message: "Live screen updated.", match };
  });
}

// ---------------------------------------------------------------- result

/** Post the result worked out from the two innings. */
export async function completeMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const teams = await loadTeams();
    let text = "";
    const match = await updateMatch(matchId, (m) => {
      if (m.innings.length < 2) throw new Rejected("Both teams need to bat. Use Quick result or No result instead.");
      const result = decideResult(m, teams);
      text = result.text;
      return { status: "completed", innings: m.innings.map((i) => ({ ...i, closed: true })), result };
    });
    await syncKnockouts();
    return { message: `Result posted: ${text}.`, match };
  });
}

export type QuickOutcome = "home" | "away" | "tie" | "noresult";

/** Enter a result directly, without (or on top of) ball-by-ball scoring. */
export async function setQuickResult(matchId: string, outcome: QuickOutcome, note?: string) {
  return run(async () => {
    await requireAdmin();
    if (!["home", "away", "tie", "noresult"].includes(outcome)) throw new Rejected("Pick a result.");
    const teams = await loadTeams();
    const name = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "Team";
    const extra = String(note ?? "").trim().slice(0, 80);
    let text = "";
    const match = await updateMatch(matchId, (m) => {
      if (!m.homeTeamId || !m.awayTeamId) throw new Rejected("Set both teams on the fixture first.");
      let result: MatchResult;
      if (outcome === "noresult") result = { winnerTeamId: null, text: "No result", noResult: true };
      else if (outcome === "tie") result = { winnerTeamId: null, text: "Match tied", noResult: false };
      else {
        const winner = outcome === "home" ? m.homeTeamId : m.awayTeamId;
        result = { winnerTeamId: winner, text: `${name(winner)} won`, noResult: false };
      }
      if (extra) result = { ...result, text: `${result.text} (${extra})` };
      text = result.text;
      return {
        status: outcome === "noresult" ? "abandoned" : "completed",
        innings: m.innings.map((i) => ({ ...i, closed: true })),
        result,
      };
    });
    await syncKnockouts();
    return { message: `Result posted: ${text}.`, match };
  });
}

export async function abandonMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const match = await updateMatch(matchId, () => ({
      status: "abandoned",
      result: { winnerTeamId: null, text: "No result", noResult: true },
    }));
    await syncKnockouts();
    return { message: "Match marked as no result.", match };
  });
}

/** Undo a posted result (e.g. a mis-click). The balls are kept. */
export async function reopenMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const match = await updateMatch(matchId, (m) => ({ status: m.innings.length ? "live" : "upcoming", result: null }));
    await syncKnockouts();
    return { message: "Match reopened. The result is removed.", match };
  });
}

/** Wipe the match back to "upcoming": every ball, both innings and the result. */
export async function resetMatch(matchId: string) {
  return run(async () => {
    await requireAdmin();
    const match = await updateMatch(matchId, () => ({ status: "upcoming", innings: [], result: null }));
    await syncKnockouts();
    return { message: "Match reset. Every ball and the result are cleared.", match };
  });
}
