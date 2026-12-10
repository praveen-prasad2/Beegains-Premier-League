import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth";
import type { AppUser } from "@/types";

export const SESSION_COOKIE = "bcl_session";
export const SESSION_MAX_AGE_S = 5 * 24 * 60 * 60; // 5 days

/** The signed-in admin (verified cookie), or null. Only the admin can sign in. */
export const getSessionUser = cache(async (): Promise<AppUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !process.env.ADMIN_SECRET) return null;
  const payload = verifySession(token);
  if (!payload) return null;

  if (payload.role === "admin" && payload.sub === "admin") {
    return { uid: "admin", email: process.env.ADMIN_EMAIL ?? null, displayName: "Admin", role: "admin", teamId: null };
  }
  return null;
});

/** For pages: send guests to /login and non-admins away. */
export async function requireAdminPage(next = "/admin"): Promise<AppUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.role !== "admin") redirect("/?denied=admin");
  return user;
}

export class AuthError extends Error {}

/** For server actions: throws AuthError, which actions turn into a toast. */
export async function requireUser(): Promise<AppUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Please sign in first.");
  return user;
}

export async function requireAdmin(): Promise<AppUser> {
  const user = await requireUser();
  if (user.role !== "admin") throw new AuthError("Only the league admin can do that.");
  return user;
}
