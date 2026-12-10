"use server";

import { cookies } from "next/headers";
import { safeEqual, signSession } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_MAX_AGE_S } from "@/lib/session";
import type { ActionResult } from "@/types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function setCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}

/** Only the league admin signs in (ADMIN_EMAIL / ADMIN_PASSWORD). */
export async function login(input: { email: string; password: string }): Promise<ActionResult> {
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  if (!email || !password) return { ok: false, error: "Enter your email and password." };
  if (!process.env.ADMIN_SECRET) return { ok: false, error: "The server is missing ADMIN_SECRET." };

  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_S;
  const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";

  if (adminEmail && adminPassword && safeEqual(email, adminEmail) && safeEqual(password, adminPassword)) {
    await setCookie(signSession({ sub: "admin", role: "admin", exp }));
    return { ok: true, message: "Signed in as admin." };
  }

  await sleep(600); // slow down password guessing
  return { ok: false, error: "Email or password is incorrect." };
}

export async function logout(): Promise<ActionResult> {
  (await cookies()).delete(SESSION_COOKIE);
  return { ok: true };
}
