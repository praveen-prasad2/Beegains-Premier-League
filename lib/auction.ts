/**
 * Pure auction rules. No database code here: the server actions read documents
 * inside a MongoDB transaction, call these functions, and write back what
 * they return. That keeps every rule unit-testable (see tests/auction.test.ts).
 *
 * Season 1 format
 * - Players are grouped in draws of 3. Each team buys exactly one player from
 *   each draw, so every squad gets 1 icon + 8 auction players = 9.
 * - Within a draw, the next player up is picked at random.
 * - Icon players are not auctioned: each team is given one at random when the
 *   data is seeded (scripts/seed.ts).
 * - Purse reserve: a team must always keep enough to buy one player (at base
 *   price) from every draw it still needs, so it can complete its squad.
 */
import type { AuctionState, Player, Team, UserRole } from "@/types";

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const fail = <T>(error: string): Outcome<T> => ({ ok: false, error });

export const DEFAULT_INCREMENT = 500;
export const DEFAULT_TIMER_SECONDS = 10;

/** A random integer in [0, max). Injected so tests are deterministic. */
export type Rng = (max: number) => number;
export const mathRng: Rng = (max) => Math.floor(Math.random() * max);

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function initialAuctionState(increment = DEFAULT_INCREMENT): AuctionState {
  return {
    status: "not_started",
    currentPlayerId: null,
    currentBid: null,
    leadingTeamId: null,
    increment,
    history: [],
    timerEnabled: false,
    timerSeconds: DEFAULT_TIMER_SECONDS,
    timerEndsAt: null,
    onePerDraw: true,
    updatedAt: null,
  };
}

/** Money a team has not spent yet. */
export function purseLeft(team: Pick<Team, "purse" | "spent">): number {
  return team.purse - team.spent;
}

/** First bid is the base price; every later bid adds the increment. */
export function nextBid(state: Pick<AuctionState, "currentBid" | "increment">, basePrice: number): number {
  return state.currentBid === null ? basePrice : state.currentBid + state.increment;
}

const auctionPlayers = (players: Player[]) => players.filter((p) => !p.isIcon);

/** Draw numbers in which `teamId` already owns a player. */
export function drawsOwned(players: Player[], teamId: string): Set<number> {
  return new Set(
    auctionPlayers(players)
      .filter((p) => p.status === "sold" && p.soldToTeamId === teamId)
      .map((p) => p.draw),
  );
}

/**
 * Money the team must keep back for the other draws it still needs a player
 * from: the cheapest base price still available in each of those draws.
 */
export function purseReserve(players: Player[], teamId: string, exceptDraw: number): number {
  const owned = drawsOwned(players, teamId);
  const cheapest = new Map<number, number>();
  for (const p of auctionPlayers(players)) {
    if (p.draw === exceptDraw || owned.has(p.draw) || p.status === "sold") continue;
    cheapest.set(p.draw, Math.min(cheapest.get(p.draw) ?? Infinity, p.basePrice));
  }
  return [...cheapest.values()].reduce((sum, v) => sum + v, 0);
}

/** The most a team may bid on the current player right now. */
export function maxBid(team: Team, players: Player[], player: Player): number {
  return purseLeft(team) - purseReserve(players, team.id, player.draw);
}

export interface Actor {
  uid: string;
  role: UserRole;
  teamId?: string | null;
}

/** Why a team cannot bid right now, or null if it can. UI and server share it. */
export function bidBlocker(state: AuctionState, player: Player | null, team: Team, players: Player[]): string | null {
  if (state.status !== "live") {
    return state.status === "paused" ? "The auction is paused." : "The auction is not live.";
  }
  if (!player || state.currentPlayerId !== player.id || player.status !== "on_block") {
    return "No player is on the block.";
  }
  if (state.leadingTeamId === team.id) return `${team.name} already has the highest bid.`;
  if (state.onePerDraw && drawsOwned(players, team.id).has(player.draw)) {
    return `${team.name} already has a player from draw ${player.draw}.`;
  }
  const amount = nextBid(state, player.basePrice);
  if (amount > purseLeft(team)) return `${team.name} does not have enough purse left.`;
  if (state.onePerDraw && amount > maxBid(team, players, player)) {
    return `${team.name} must keep ${money(purseReserve(players, team.id, player.draw))} for its remaining draws.`;
  }
  return null;
}

export interface BidRequest {
  state: AuctionState;
  player: Player | null;
  team: Team | null;
  players: Player[];
  actor: Actor;
  /** The player the client saw on the block. */
  playerId: string;
  /** The amount the client's button showed. Rejected if the bid has moved. */
  expectedBid: number;
}

/** Full server-side check for a bid. Returns the amount to record. */
export function canBid(req: BidRequest): Outcome<number> {
  const { state, player, team, players, actor, playerId, expectedBid } = req;
  if (!team) return fail("Unknown team.");

  const isAdmin = actor.role === "admin";
  const isOwnTeam = actor.role === "owner" && actor.teamId === team.id;
  if (!isAdmin && !isOwnTeam) return fail("You can only bid for your own team.");

  if (!player || player.id !== playerId || state.currentPlayerId !== playerId) {
    return fail("That player is no longer on the block.");
  }

  const blocker = bidBlocker(state, player, team, players);
  if (blocker) return fail(blocker);

  const amount = nextBid(state, player.basePrice);
  if (amount !== expectedBid) {
    return fail(`The bid has moved to ${money(amount)}. Check the new price and try again.`);
  }
  return ok(amount);
}

/** Record an accepted bid on the state. */
export function applyBid(state: AuctionState, bid: { bidId: string; teamId: string; amount: number }, now: number): AuctionState {
  return {
    ...state,
    currentBid: bid.amount,
    leadingTeamId: bid.teamId,
    history: [...state.history, bid],
    timerEndsAt: state.timerEnabled ? now + state.timerSeconds * 1000 : null,
    updatedAt: now,
  };
}

/** Remove the latest bid on the current lot and restore the one before it. */
export function undoLastBid(state: AuctionState, now: number): Outcome<{ state: AuctionState; removedBidId: string }> {
  const last = state.history[state.history.length - 1];
  if (!last) return fail("There is no bid to undo.");
  const history = state.history.slice(0, -1);
  const previous = history[history.length - 1] ?? null;
  return ok({
    removedBidId: last.bidId,
    state: {
      ...state,
      history,
      currentBid: previous?.amount ?? null,
      leadingTeamId: previous?.teamId ?? null,
      timerEndsAt: state.timerEnabled ? now + state.timerSeconds * 1000 : null,
      updatedAt: now,
    },
  });
}

/**
 * Next player up: a random pending player from the lowest draw that still has
 * pending players. `exceptId` skips the player just passed over (when others remain).
 */
export function pickNextPlayer(players: Player[], rng: Rng = mathRng, exceptId?: string): Player | null {
  const pending = auctionPlayers(players).filter((p) => p.status === "pending");
  if (pending.length === 0) return null;
  const draw = Math.min(...pending.map((p) => p.draw));
  let pool = pending.filter((p) => p.draw === draw).sort((a, b) => a.order - b.order);
  if (exceptId && pool.length > 1) pool = pool.filter((p) => p.id !== exceptId);
  return pool[rng(pool.length)] ?? null;
}

/** Put `next` on the block (or finish the auction when nobody is left). Resets the bid fields. */
export function openLot(state: AuctionState, next: Player | null, now: number): AuctionState {
  const base = { ...state, currentBid: null, leadingTeamId: null, history: [], updatedAt: now };
  if (!next) return { ...base, status: "completed", currentPlayerId: null, timerEndsAt: null };
  return {
    ...base,
    currentPlayerId: next.id,
    timerEndsAt: state.timerEnabled && state.status === "live" ? now + state.timerSeconds * 1000 : null,
  };
}

function requireLot(state: AuctionState, player: Player | null): string | null {
  if (state.status !== "live" && state.status !== "paused") return "The auction is not running.";
  if (!player || state.currentPlayerId !== player.id || player.status !== "on_block") {
    return "No player is on the block.";
  }
  return null;
}

/** Hammer: the leading team buys the player at the current bid. */
export function sell(state: AuctionState, player: Player | null, team: Team | null, now: number): Outcome<{ player: Player; team: Team }> {
  const lotError = requireLot(state, player);
  if (lotError) return fail(lotError);
  if (state.currentBid === null || !state.leadingTeamId) {
    return fail("There are no bids yet. Mark the player unsold instead.");
  }
  if (!team || team.id !== state.leadingTeamId) return fail("Leading team not found.");
  if (state.currentBid > purseLeft(team)) return fail(`${team.name} cannot afford this bid.`);

  return ok({
    player: { ...player!, status: "sold", soldToTeamId: team.id, soldPrice: state.currentBid, acquiredBy: "auction", resolvedAt: now },
    team: {
      ...team,
      spent: team.spent + state.currentBid,
      playerIds: team.playerIds.includes(player!.id) ? team.playerIds : [...team.playerIds, player!.id],
    },
  });
}

/** Nobody bought the player. Only allowed while there is no bid on the table. */
export function markUnsold(state: AuctionState, player: Player | null, now: number): Outcome<{ player: Player }> {
  const lotError = requireLot(state, player);
  if (lotError) return fail(lotError);
  if (state.currentBid !== null) return fail("A bid is on the table. Sell the player or undo the bids first.");
  return ok({ player: { ...player!, status: "unsold", soldToTeamId: null, soldPrice: null, resolvedAt: now } });
}

/** Skip the current player without a result: they go back into the queue. */
export function skipLot(state: AuctionState, player: Player | null): Outcome<{ player: Player }> {
  const lotError = requireLot(state, player);
  if (lotError) return fail(lotError);
  if (state.currentBid !== null) return fail("A bid is on the table. Sell, undo the bids, or mark unsold first.");
  return ok({ player: { ...player!, status: "pending" } });
}

/** "Draw 2 · player 1 of 3" position of the player on the block. */
export function drawProgress(players: Player[], player: Player | null): { draw: number; index: number; size: number; totalDraws: number } | null {
  if (!player || player.isIcon) return null;
  const all = auctionPlayers(players);
  const inDraw = all.filter((p) => p.draw === player.draw);
  const done = inDraw.filter((p) => p.status === "sold" || p.status === "unsold").length;
  return { draw: player.draw, index: done + 1, size: inDraw.length, totalDraws: new Set(all.map((p) => p.draw)).size };
}

// ---------------------------------------------------------------- icon players

/** The icon player assigned to a team, if any. */
export function teamIcon(players: Player[], teamId: string): Player | null {
  return players.find((p) => p.isIcon && p.status === "sold" && p.soldToTeamId === teamId) ?? null;
}

// ---------------------------------------------------------------- bookkeeping

/** Recompute every team's spend and squad from the players (after manual edits). */
export function recomputeTeams(teams: Team[], players: Player[]): Team[] {
  return teams.map((team) => {
    const squad = players.filter((p) => p.status === "sold" && p.soldToTeamId === team.id);
    return { ...team, spent: squad.reduce((s, p) => s + (p.soldPrice ?? 0), 0), playerIds: squad.map((p) => p.id) };
  });
}
