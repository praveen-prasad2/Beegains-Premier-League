// Document shapes (MongoDB). Times are stored as epoch milliseconds (numbers)
// so they serialise cleanly between server and client components.

export type PlayerRole = "Batter" | "Bowler" | "All-rounder" | "Wicket-keeper" | "Fielder";
export const PLAYER_ROLES: PlayerRole[] = ["Batter", "Bowler", "All-rounder", "Wicket-keeper", "Fielder"];

export type PlayerStatus = "pending" | "on_block" | "sold" | "unsold";

export interface Team {
  id: string;
  name: string;
  slug: string;
  initial: string;
  color: string;
  /** Logo image path, e.g. /teams/super-kings.webp. Falls back to the initial. */
  logo?: string | null;
  captain: string;
  ownerUid: string | null;
  /** Kept so the admin form can show who owns the team. */
  ownerEmail?: string | null;
  purse: number;
  spent: number;
  playerIds: string[];
}

export interface Player {
  id: string;
  name: string;
  role: PlayerRole;
  photoUrl?: string | null;
  basePrice: number;
  status: PlayerStatus;
  soldToTeamId?: string | null;
  soldPrice?: number | null;
  order: number;
  /** Auction draw (pot) number: each team may buy one player per draw. 0 for icon players. */
  draw: number;
  /** Icon players are not auctioned: each team is given one at random when the data is seeded. */
  isIcon: boolean;
  acquiredBy?: "auction" | "icon" | "manual" | null;
  /** When the player was sold or marked unsold (for the sold log). */
  resolvedAt?: number | null;
}

export type AuctionStatus = "not_started" | "live" | "paused" | "completed";

/** One bid on the current lot; kept on the state doc so "undo" is transactional. */
export interface BidEntry {
  bidId: string;
  teamId: string;
  amount: number;
}

export interface AuctionState {
  status: AuctionStatus;
  currentPlayerId: string | null;
  currentBid: number | null;
  leadingTeamId: string | null;
  increment: number;
  /** Bids on the current lot, oldest first. */
  history: BidEntry[];
  timerEnabled: boolean;
  timerSeconds: number;
  timerEndsAt: number | null;
  /** Each team may buy only one player from each draw. */
  onePerDraw: boolean;
  updatedAt: number | null;
}

/** auction/state/bids/{id} */
export interface Bid {
  id: string;
  playerId: string;
  teamId: string;
  amount: number;
  uid: string;
  createdAt: number;
  undone?: boolean;
}

export type MatchStatus = "upcoming" | "live" | "completed" | "abandoned";
export type MatchStage = "league" | "semi" | "final";

export type ExtraType = "wd" | "nb" | "b" | "lb";
export type WicketKind =
  | "bowled"
  | "caught"
  | "run out"
  | "stumped"
  | "hit wicket"
  | "retired out";
export const WICKET_KINDS: WicketKind[] = [
  "bowled",
  "caught",
  "run out",
  "stumped",
  "hit wicket",
  "retired out",
];

export interface BallEvent {
  id: string;
  batter: string;
  nonStriker?: string;
  bowler: string;
  /** Runs off the bat. */
  runs: number;
  extra: ExtraType | null;
  /**
   * Extra runs on this ball. wd/nb: includes the 1-run penalty (a wide that
   * runs to the boundary is 5). b/lb: the runs taken.
   */
  extraRuns: number;
  wicket: { kind: WicketKind; playerOut: string; fielder?: string } | null;
  at: number;
}

export interface Innings {
  battingTeamId: string;
  bowlingTeamId: string;
  events: BallEvent[];
  closed: boolean;
  /** Who is in right now (set by the scorer after each ball), for the live screen. */
  striker?: string | null;
  nonStriker?: string | null;
  bowler?: string | null;
}

export interface MatchResult {
  winnerTeamId: string | null;
  text: string;
  noResult: boolean;
}

export interface Match {
  id: string;
  matchNo: number;
  label: string;
  stage: MatchStage;
  date: string;
  time: string;
  venue: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  /** Shown when a team is not decided yet, e.g. "1st" for the final. */
  homePlaceholder?: string | null;
  awayPlaceholder?: string | null;
  oversPerInnings: number;
  /** Most overs one bowler may bowl in an innings. */
  maxOversPerBowler: number;
  status: MatchStatus;
  innings: Innings[];
  result: MatchResult | null;
  /** Last change (epoch ms), so the scoring console can tell which copy is newer. */
  updatedAt?: number;
}

export type UserRole = "admin" | "owner" | "viewer";

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: UserRole;
  teamId?: string | null;
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string };
