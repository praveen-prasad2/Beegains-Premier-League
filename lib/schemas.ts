import { z } from "zod";
import { PLAYER_ROLES, WICKET_KINDS } from "@/types";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #4B1F8C");
const slug = z.string().min(1).max(60).regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes only");

export const teamSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  slug,
  initial: z.string().trim().min(1).max(3),
  color: hex,
  captain: z.string().trim().max(60),
  purse: z.number({ invalid_type_error: "Enter a number" }).int().min(0).max(1_000_000),
});
export type TeamInput = z.infer<typeof teamSchema>;

export const playerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  role: z.enum(PLAYER_ROLES as [string, ...string[]]),
  basePrice: z.number({ invalid_type_error: "Enter a number" }).int().min(0).max(100_000),
  order: z.number({ invalid_type_error: "Enter a number" }).int().min(0).max(10_000),
  draw: z.number({ invalid_type_error: "Enter a number" }).int().min(0).max(100),
  isIcon: z.boolean(),
  /** Manual correction: the team the player belongs to ("" = not in a team). */
  teamId: z.string(),
  price: z.number({ invalid_type_error: "Enter a number" }).int().min(0).max(10_000_000),
});
export type PlayerInput = z.infer<typeof playerSchema>;

export const fixtureSchema = z.object({
  matchNo: z.number({ invalid_type_error: "Enter a number" }).int().min(1),
  label: z.string().trim().min(1).max(40),
  stage: z.enum(["league", "semi", "final"]),
  date: z.string().trim().max(40),
  time: z.string().trim().max(20),
  venue: z.string().trim().max(80),
  homeTeamId: z.string(),
  awayTeamId: z.string(),
  homePlaceholder: z.string().trim().max(20),
  awayPlaceholder: z.string().trim().max(20),
  oversPerInnings: z.number({ invalid_type_error: "Enter a number" }).int().min(1).max(50),
  maxOversPerBowler: z.number({ invalid_type_error: "Enter a number" }).int().min(1).max(50),
}).refine((v) => !v.homeTeamId || v.homeTeamId !== v.awayTeamId, {
  message: "Pick two different teams",
  path: ["awayTeamId"],
});
export type FixtureInput = z.infer<typeof fixtureSchema>;

export const bidSchema = z.object({
  teamId: z.string().min(1),
  playerId: z.string().min(1),
  expectedBid: z.number().int().min(0),
});

export const ballSchema = z
  .object({
    batter: z.string().trim().min(1, "Batter is required").max(60),
    nonStriker: z.string().trim().max(60).optional(),
    bowler: z.string().trim().min(1, "Bowler is required").max(60),
    runs: z.number().int().min(0).max(7),
    extra: z.enum(["wd", "nb", "b", "lb"]).nullable(),
    extraRuns: z.number().int().min(0).max(7),
    wicket: z
      .object({
        kind: z.enum(WICKET_KINDS as [string, ...string[]]),
        playerOut: z.string().trim().min(1).max(60),
        fielder: z.string().trim().max(60).optional(),
      })
      .nullable(),
  })
  .superRefine((b, ctx) => {
    if ((b.extra === "wd" || b.extra === "b" || b.extra === "lb") && b.runs !== 0) {
      ctx.addIssue({ code: "custom", message: "Runs off the bat must be 0 on a wide, bye or leg-bye", path: ["runs"] });
    }
    if ((b.extra === "wd" || b.extra === "nb") && b.extraRuns < 1) {
      ctx.addIssue({ code: "custom", message: "A wide or no-ball is at least 1 extra", path: ["extraRuns"] });
    }
    if (b.extra === null && b.extraRuns !== 0) {
      ctx.addIssue({ code: "custom", message: "Extra runs need an extra type", path: ["extraRuns"] });
    }
  });
export type BallInput = z.infer<typeof ballSchema>;
