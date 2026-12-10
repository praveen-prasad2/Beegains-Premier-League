import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string }> };

/** Only allow same-site relative redirects. */
function safeNext(value?: string) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/auction";
}

export default async function LoginPage({ searchParams }: Props) {
  const next = safeNext((await searchParams).next);
  const user = await getSessionUser();

  return (
    <div className="container-page flex justify-center py-12 sm:py-20">
      <div className="w-full max-w-md rounded-[var(--radius-card)] bg-royal p-6 sm:p-8">
        <h1 className="font-heading text-5xl text-white">Sign in</h1>
        <p className="mt-2 text-mist">
          Admin only: sign in to run the auction, bid for the teams and score matches.
        </p>
        <div className="mt-8">
          {user ? (
            <div className="space-y-4">
              <p className="text-mist">
                Signed in as <strong className="text-white">{user.displayName ?? user.email}</strong> ({user.role}).
              </p>
              <SignOutButton />
            </div>
          ) : (
            <LoginForm next={next} />
          )}
        </div>
      </div>
    </div>
  );
}
