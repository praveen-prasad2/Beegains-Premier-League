"use server";

import { randomInt, randomUUID } from "node:crypto";
import type { ClientSession, Db } from "mongodb";
import { AUCTION_STATE_ID, COLLECTIONS, db, fromDoc, fromDocs, withTransaction } from "@/lib/db";
import { syncTeams } from "@/lib/team-sync";
import { AuthError, requireAdmin, requireUser } from "@/lib/session";
import {
  applyBid,
  canBid,
  initialAuctionState,
  markUnsold,
  openLot,
  pickNextPlayer,
  sell,
  skipLot,
  undoLastBid,
  type Rng,
} from "@/lib/auction";
import { bidSchema } from "@/lib/schemas";
import { errorMessage } from "@/lib/utils";
import type { ActionResult, AuctionState, Player, Team } from "@/types";

/** Draws use a cryptographically secure random source. */
const secureRng: Rng = (max) => randomInt(max);

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** A rule said no: the message is shown to the user as-is. */
class Rejected extends Error {}

type Doc = { _id: string; [key: string]: unknown };

async function run(fn: () => Promise<string | void>): Promise<ActionResult> {
  try {
    const message = await fn();
    return { ok: true, message: message ?? undefined };
  } catch (err) {
    if (err instanceof Rejected || err instanceof AuthError) return { ok: false, error: err.message };
    console.error("[auction]", err);
    return { ok: false, error: errorMessage(err) };
  }
}

function must<T>(outcome: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!outcome.ok) throw new Rejected(outcome.error);
  return outcome.value;
}

const col = (d: Db, name: string) => d.collection<Doc>(name);

async function readState(d: Db, session?: ClientSession): Promise<AuctionState> {
  const doc = await col(d, COLLECTIONS.auction).findOne({ _id: AUCTION_STATE_ID }, { session });
  if (!doc) return initialAuctionState();
  const { _id, ...state } = doc;
  return { ...initialAuctionState(), ...(state as Partial<AuctionState>) };
}

async function writeState(d: Db, state: AuctionState, session?: ClientSession) {
  await col(d, COLLECTIONS.auction).replaceOne({ _id: AUCTION_STATE_ID }, { _id: AUCTION_STATE_ID, ...state }, { upsert: true, session });
}

async function readPlayer(d: Db, id: string, session: ClientSession) {
  return fromDoc<Player>(await col(d, COLLECTIONS.players).findOne({ _id: id }, { session }));
}

async function readTeam(d: Db, id: string, session: ClientSession) {
  return fromDoc<Team>(await col(d, COLLECTIONS.teams).findOne({ _id: id }, { session }));
}

/** Reads the state, every player and the player on the block. */
async function loadLot(d: Db, session: ClientSession) {
  const state = await readState(d, session);
  const players = fromDocs<Player>(await col(d, COLLECTIONS.players).find({}, { session }).toArray());
  const player = players.find((p) => p.id === state.currentPlayerId) ?? null;
  return { state, players, player };
}

/** Puts the next player on the block (or completes the auction) and saves the state. */
async function writeNextLot(d: Db, session: ClientSession, state: AuctionState, next: Player | null, now: number) {
  if (next) await col(d, COLLECTIONS.players).updateOne({ _id: next.id }, { $set: { status: "on_block" } }, { session });
  await writeState(d, openLot(state, next, now), session);
}

function playerFields(p: Player) {
  return {
    status: p.status,
    acquiredBy: p.acquiredBy ?? null,
    soldToTeamId: p.soldToTeamId ?? null,
    soldPrice: p.soldPrice ?? null,
    resolvedAt: p.resolvedAt ?? null,
  };
}

// ---------------------------------------------------------------- bidding

export async function placeBid(input: { teamId: string; playerId: string; expectedBid: number }) {
  return run(async () => {
    const user = await requireUser();
    const { teamId, playerId, expectedBid } = bidSchema.parse(input);

    // A transaction: if two bids race, MongoDB retries the loser, which then
    // sees the new price and is rejected as stale by canBid.
    const amount = await withTransaction(async (session, d) => {
      const state = await readState(d, session);
      const players = fromDocs<Player>(await col(d, COLLECTIONS.players).find({}, { session }).toArray());
      const amount = must(
        canBid({
          state,
          player: players.find((p) => p.id === playerId) ?? null,
          team: await readTeam(d, teamId, session),
          players,
          actor: { uid: user.uid, role: user.role, teamId: user.teamId },
          playerId,
          expectedBid,
        }),
      );
      const now = Date.now();
      const bidId = randomUUID();
      await writeState(d, applyBid(state, { bidId, teamId, amount }, now), session);
      await col(d, COLLECTIONS.bids).insertOne(
        { _id: bidId, playerId, teamId, amount, uid: user.uid, createdAt: now, undone: false },
        { session },
      );
      return amount;
    });
    return `Bid of ${money(amount)} placed.`;
  });
}

export async function undoBid() {
  return run(async () => {
    await requireAdmin();
    await withTransaction(async (session, d) => {
      const state = await readState(d, session);
      const { state: next, removedBidId } = must(undoLastBid(state, Date.now()));
      await writeState(d, next, session);
      await col(d, COLLECTIONS.bids).updateOne({ _id: removedBidId }, { $set: { undone: true } }, { session });
    });
    return "Last bid undone.";
  });
}

// ---------------------------------------------------------------- lots

export async function startAuction() {
  return run(async () => {
    await requireAdmin();
    await withTransaction(async (session, d) => {
      const { state, players, player } = await loadLot(d, session);
      if ((state.status === "live" || state.status === "paused") && player) {
        throw new Rejected("The auction is already running.");
      }
      const next = pickNextPlayer(players, secureRng);
      if (!next) throw new Rejected("There are no players waiting. Add players or re-queue unsold ones.");
      await writeNextLot(d, session, { ...state, status: "live" }, next, Date.now());
    });
    return "Auction is live.";
  });
}

export async function hammerSold() {
  return run(async () => {
    await requireAdmin();
    return withTransaction(async (session, d) => {
      const { state, players, player } = await loadLot(d, session);
      const team = state.leadingTeamId ? await readTeam(d, state.leadingTeamId, session) : null;
      const now = Date.now();
      const sold = must(sell(state, player, team, now));

      await col(d, COLLECTIONS.players).updateOne({ _id: sold.player.id }, { $set: playerFields(sold.player) }, { session });
      await col(d, COLLECTIONS.teams).updateOne(
        { _id: sold.team.id },
        { $set: { spent: sold.team.spent, playerIds: sold.team.playerIds } },
        { session },
      );
      const remaining = players.map((p) => (p.id === sold.player.id ? sold.player : p));
      await writeNextLot(d, session, state, pickNextPlayer(remaining, secureRng), now);
      return `${sold.player.name} sold to ${sold.team.name} for ${money(sold.player.soldPrice ?? 0)}.`;
    });
  });
}

export async function markPlayerUnsold() {
  return run(async () => {
    await requireAdmin();
    return withTransaction(async (session, d) => {
      const { state, players, player } = await loadLot(d, session);
      const now = Date.now();
      const { player: unsold } = must(markUnsold(state, player, now));
      await col(d, COLLECTIONS.players).updateOne({ _id: unsold.id }, { $set: playerFields(unsold) }, { session });
      const remaining = players.map((p) => (p.id === unsold.id ? unsold : p));
      await writeNextLot(d, session, state, pickNextPlayer(remaining, secureRng), now);
      return `${unsold.name} is unsold.`;
    });
  });
}

/** Skip the current player (no bids yet): back in the queue, next one up. */
export async function nextPlayer() {
  return run(async () => {
    await requireAdmin();
    await withTransaction(async (session, d) => {
      const { state, players, player } = await loadLot(d, session);
      const { player: skipped } = must(skipLot(state, player));
      const back = players.map((p) => (p.id === skipped.id ? skipped : p));
      const next = pickNextPlayer(back, secureRng, skipped.id) ?? skipped;
      if (next.id !== skipped.id) {
        await col(d, COLLECTIONS.players).updateOne({ _id: skipped.id }, { $set: { status: "pending" } }, { session });
      }
      await writeNextLot(d, session, state, next, Date.now());
    });
    return "Moved to the next player.";
  });
}

// ---------------------------------------------------------------- controls

export async function togglePause() {
  return run(async () => {
    await requireAdmin();
    return withTransaction(async (session, d) => {
      const state = await readState(d, session);
      const now = Date.now();
      if (state.status === "live") {
        await writeState(d, { ...state, status: "paused", timerEndsAt: null, updatedAt: now }, session);
        return "Auction paused.";
      }
      if (state.status === "paused") {
        await writeState(
          d,
          { ...state, status: "live", timerEndsAt: state.timerEnabled ? now + state.timerSeconds * 1000 : null, updatedAt: now },
          session,
        );
        return "Auction resumed.";
      }
      throw new Rejected("The auction is not running.");
    });
  });
}

export async function setTimer(enabled: boolean, seconds?: number) {
  return run(async () => {
    await requireAdmin();
    await withTransaction(async (session, d) => {
      const state = await readState(d, session);
      const timerSeconds = seconds && seconds >= 3 && seconds <= 120 ? Math.round(seconds) : state.timerSeconds;
      const now = Date.now();
      await writeState(
        d,
        {
          ...state,
          timerEnabled: enabled,
          timerSeconds,
          timerEndsAt: enabled && state.status === "live" ? now + timerSeconds * 1000 : null,
          updatedAt: now,
        },
        session,
      );
    });
    return enabled ? "Countdown timer on." : "Countdown timer off.";
  });
}

export async function setIncrement(increment: number) {
  return run(async () => {
    await requireAdmin();
    if (!Number.isInteger(increment) || increment < 1 || increment > 10_000) {
      throw new Rejected("Increment must be a whole number of points.");
    }
    await withTransaction(async (session, d) => {
      const state = await readState(d, session);
      await writeState(d, { ...state, increment, updatedAt: Date.now() }, session);
    });
    return `Bid increment set to ${money(increment)}.`;
  });
}

/** Put every unsold player back in the queue. */
export async function requeueUnsold() {
  return run(async () => {
    await requireAdmin();
    const res = await col(await db(), COLLECTIONS.players).updateMany(
      { status: "unsold" },
      { $set: { status: "pending", resolvedAt: null } },
    );
    if (res.modifiedCount === 0) throw new Rejected("There are no unsold players.");
    const n = res.modifiedCount;
    return `${n} unsold player${n === 1 ? "" : "s"} back in the queue. Press Start to continue.`;
  });
}

/** One-player-per-draw rule. */
export async function setAuctionRules(input: { onePerDraw: boolean }) {
  return run(async () => {
    await requireAdmin();
    await withTransaction(async (session, d) => {
      const state = await readState(d, session);
      await writeState(d, { ...state, onePerDraw: Boolean(input.onePerDraw), updatedAt: Date.now() }, session);
    });
    return "Auction rules saved.";
  });
}

/**
 * Wipe all auction results: every auctioned player pending, bid log cleared. Captains stay with their teams.
 * Refused once the auction is complete, so the final squads can't be wiped by accident.
 */
export async function resetAuction() {
  return run(async () => {
    await requireAdmin();
    await withTransaction(async (session, d) => {
      const old = await readState(d, session);
      if (old.status === "completed") throw new Rejected("The auction is complete, so it can't be reset.");
      await col(d, COLLECTIONS.players).updateMany(
        { isIcon: { $ne: true } },
        { $set: { status: "pending", soldToTeamId: null, soldPrice: null, acquiredBy: null, resolvedAt: null } },
        { session },
      );
      await syncTeams(d, session);
      await col(d, COLLECTIONS.bids).deleteMany({}, { session });
      await writeState(
        d,
        {
          ...initialAuctionState(old.increment),
          timerEnabled: old.timerEnabled,
          timerSeconds: old.timerSeconds,
          onePerDraw: old.onePerDraw,
          updatedAt: Date.now(),
        },
        session,
      );
    });
    return "Auction reset. Captains stay with their teams.";
  });
}
