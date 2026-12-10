import { describe, expect, it } from "vitest";
import {
  applyBid,
  bidBlocker,
  canBid,
  drawProgress,
  initialAuctionState,
  markUnsold,
  maxBid,
  nextBid,
  openLot,
  pickNextPlayer,
  purseReserve,
  recomputeTeams,
  sell,
  skipLot,
  undoLastBid,
  type Actor,
  type Rng,
} from "@/lib/auction";
import type { AuctionState, Player, Team } from "@/types";

const NOW = 1_700_000_000_000;
const first: Rng = () => 0;
const last: Rng = (max) => max - 1;

const team = (id: string, over: Partial<Team> = {}): Team => ({
  id,
  name: `Team ${id.toUpperCase()}`,
  slug: `team-${id}`,
  initial: id.toUpperCase(),
  color: "#5B3BE0",
  captain: "",
  ownerUid: null,
  purse: 100_000,
  spent: 0,
  playerIds: [],
  ...over,
});

const player = (id: string, draw: number, over: Partial<Player> = {}): Player => ({
  id,
  name: id,
  role: "All-rounder",
  basePrice: 5000,
  status: "pending",
  order: Number(id.replace(/\D/g, "")) || 0,
  draw,
  isIcon: false,
  ...over,
});

const live = (over: Partial<AuctionState> = {}): AuctionState => ({
  ...initialAuctionState(500),
  status: "live",
  currentPlayerId: "p1",
  ...over,
});

const onBlock = player("p1", 1, { status: "on_block" });
const pool = [onBlock, player("p2", 1), player("p3", 1), player("p4", 2), player("p5", 2), player("p6", 2)];
const admin: Actor = { uid: "admin", role: "admin" };
const ownerA: Actor = { uid: "owner-a", role: "owner", teamId: "a" };

describe("nextBid", () => {
  it("opens at the base price, then adds the increment", () => {
    expect(nextBid({ currentBid: null, increment: 500 }, 5000)).toBe(5000);
    expect(nextBid({ currentBid: 5000, increment: 500 }, 5000)).toBe(5500);
  });
});

describe("canBid", () => {
  const base = { state: live(), player: onBlock, team: team("a"), players: pool, playerId: "p1", expectedBid: 5000 };

  it("accepts the owner's first bid at base price", () => {
    expect(canBid({ ...base, actor: ownerA })).toEqual({ ok: true, value: 5000 });
  });

  it("lets an admin bid for any team, but not owners for other teams or viewers", () => {
    expect(canBid({ ...base, team: team("b"), actor: admin }).ok).toBe(true);
    expect(canBid({ ...base, team: team("b"), actor: ownerA }).ok).toBe(false);
    expect(canBid({ ...base, actor: { uid: "v", role: "viewer" } }).ok).toBe(false);
  });

  it("rejects when the auction is not live", () => {
    expect(canBid({ ...base, state: live({ status: "paused" }), actor: admin }).ok).toBe(false);
  });

  it("rejects a team that is already leading", () => {
    const state = live({ currentBid: 5000, leadingTeamId: "a" });
    expect(canBid({ ...base, state, expectedBid: 5500, actor: ownerA }).ok).toBe(false);
  });

  it("rejects a stale bid when the price has moved", () => {
    const state = live({ currentBid: 5000, leadingTeamId: "b" });
    const r = canBid({ ...base, state, expectedBid: 5000, actor: ownerA });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/moved to ₹5,500/);
  });

  it("rejects a team that already owns a player from this draw", () => {
    const players = [onBlock, player("p2", 1, { status: "sold", soldToTeamId: "a" }), player("p3", 1)];
    const r = canBid({ ...base, players, actor: ownerA });
    expect(r).toEqual({ ok: false, error: "Team A already has a player from draw 1." });
  });

  it("allows it when the one-per-draw rule is off", () => {
    const players = [onBlock, player("p2", 1, { status: "sold", soldToTeamId: "a" })];
    expect(canBid({ ...base, state: live({ onePerDraw: false }), players, actor: ownerA }).ok).toBe(true);
  });

  it("keeps a reserve for the team's remaining draws", () => {
    // Team A has 12,000 left and still needs draw 2 (cheapest base 5,000): max bid 7,000.
    const poor = team("a", { spent: 88_000 });
    expect(maxBid(poor, pool, onBlock)).toBe(7000);
    const state = live({ currentBid: 7000, leadingTeamId: "b" });
    const r = canBid({ ...base, state, team: poor, expectedBid: 7500, actor: ownerA });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/keep ₹5,000/);
  });
});

describe("purseReserve", () => {
  it("ignores draws the team already has and the current draw", () => {
    const players = [...pool, player("p7", 3, { basePrice: 8000 }), player("p8", 3, { status: "sold", soldToTeamId: "a" })];
    expect(purseReserve(players, "a", 1)).toBe(5000); // draw 2 only
    expect(purseReserve(players, "b", 1)).toBe(13_000); // draws 2 and 3
  });
});

describe("applyBid / undoLastBid", () => {
  it("records bids and undoes back to the previous one", () => {
    let s = applyBid(live({ timerEnabled: true }), { bidId: "b1", teamId: "a", amount: 5000 }, NOW);
    expect(s.timerEndsAt).toBe(NOW + 10_000);
    s = applyBid(s, { bidId: "b2", teamId: "b", amount: 5500 }, NOW);
    const r = undoLastBid(s, NOW);
    expect(r.ok && r.value.state).toMatchObject({ currentBid: 5000, leadingTeamId: "a" });
    expect(undoLastBid(live(), NOW).ok).toBe(false);
  });
});

describe("sell / unsold / skip", () => {
  it("sells to the leading team at the current bid", () => {
    const r = sell(live({ currentBid: 8000, leadingTeamId: "a" }), onBlock, team("a", { spent: 1000 }), NOW);
    expect(r.ok && r.value.player).toMatchObject({ status: "sold", soldToTeamId: "a", soldPrice: 8000, acquiredBy: "auction" });
    expect(r.ok && r.value.team.spent).toBe(9000);
  });

  it("cannot sell with no bids, or to a team that is not leading", () => {
    expect(sell(live(), onBlock, team("a"), NOW).ok).toBe(false);
    expect(sell(live({ currentBid: 8000, leadingTeamId: "b" }), onBlock, team("a"), NOW).ok).toBe(false);
  });

  it("unsold and skip only when there are no bids", () => {
    expect(markUnsold(live(), onBlock, NOW).ok).toBe(true);
    expect(markUnsold(live({ currentBid: 5000, leadingTeamId: "a" }), onBlock, NOW).ok).toBe(false);
    expect(skipLot(live(), onBlock).ok && skipLot(live(), onBlock)).toMatchObject({ value: { player: { status: "pending" } } });
  });
});

describe("pickNextPlayer / openLot", () => {
  it("picks at random within the lowest draw that has pending players", () => {
    const players = [player("p1", 1, { status: "sold" }), player("p2", 1), player("p3", 1), player("p4", 2)];
    expect(pickNextPlayer(players, first)?.id).toBe("p2");
    expect(pickNextPlayer(players, last)?.id).toBe("p3");
  });

  it("moves on to the next draw, skips icons, and can exclude the skipped player", () => {
    const players = [player("i1", 0, { isIcon: true }), player("p1", 1, { status: "sold" }), player("p4", 2), player("p5", 2)];
    expect(pickNextPlayer(players, first)?.id).toBe("p4");
    expect(pickNextPlayer(players, first, "p4")?.id).toBe("p5");
    expect(pickNextPlayer([player("p1", 1, { status: "sold" })], first)).toBeNull();
  });

  it("opens a fresh lot, or completes the auction", () => {
    const s = openLot(live({ currentBid: 9000, leadingTeamId: "a" }), player("p2", 1), NOW);
    expect(s).toMatchObject({ currentPlayerId: "p2", currentBid: null, leadingTeamId: null, history: [] });
    expect(openLot(live(), null, NOW).status).toBe("completed");
  });

  it("reports draw progress", () => {
    const players = [player("p1", 1, { status: "sold" }), player("p2", 1, { status: "on_block" }), player("p3", 1), player("p4", 2)];
    expect(drawProgress(players, players[1]!)).toEqual({ draw: 1, index: 2, size: 3, totalDraws: 2 });
  });
});

describe("bidBlocker and recomputeTeams", () => {
  it("returns null when the team can bid", () => {
    expect(bidBlocker(live(), onBlock, team("a"), pool)).toBeNull();
  });

  it("recomputes spend and squads from sold players", () => {
    const players = [
      player("p1", 1, { status: "sold", soldToTeamId: "a", soldPrice: 7000 }),
      player("p2", 1, { status: "sold", soldToTeamId: "a", soldPrice: 3000 }),
      player("p3", 1, { status: "unsold" }),
    ];
    const [a, b] = recomputeTeams([team("a", { spent: 1 }), team("b", { spent: 5 })], players);
    expect(a).toMatchObject({ spent: 10_000, playerIds: ["p1", "p2"] });
    expect(b).toMatchObject({ spent: 0, playerIds: [] });
  });
});
