import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Player, Team } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "₹1,00,000" (Indian digit grouping). */
export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `₹${value.toLocaleString("en-IN")}`;
}

/** Legal balls -> "4.3" */
export function oversFromBalls(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function initials(name: string): string {
  const parts = name.replace(/[[\]]/g, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Readable text colour on a team colour: white, or dark ink on light colours such as yellow. */
export function textOn(hex: string | null | undefined): string {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return "#ffffff";
  return 1.05 / (luminance(hex) + 0.05) >= 4.5 ? "#ffffff" : "#0b1324";
}

/** The team's captain is whoever its Captain field names (Admin -> Teams); with none set, its icon player. */
export function isTeamCaptain(player: Player, team: Team | null | undefined): boolean {
  if (!team) return false;
  const captain = team.captain?.trim().toLowerCase();
  return captain ? player.name.trim().toLowerCase() === captain : player.isIcon;
}
