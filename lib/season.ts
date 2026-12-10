/**
 * Season-wide copy and settings. Everything in [square brackets] is a
 * placeholder: replace it with real data.
 */
export const SEASON = {
  name: "Beegains Cricket League",
  short: "BCL",
  season: "Season 1",
  edition: "Inaugural Edition",
  organiser: "BEEGAINS Technology Solutions",
  intro:
    "Three teams, one trophy: the first season of Beegains' own cricket league, with a live player auction.",
  format: "6",
  dates: "Thu, 17 Dec",
  /** Players per side (each squad: 1 icon + one player from each of 8 draws). */
  playersPerSide: 9,
  /** Wickets that end an innings: players per side minus one. */
  wicketsPerInnings: 8,
  oversPerInnings: 6,
  /** 6 overs ÷ 5 bowlers, rounded up: no bowler may bowl more than 2 overs. */
  maxOversPerBowler: 2,
  currency: "INR",
} as const;
