import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdminPage();
  return (
    <div className="container-page py-6 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[14rem_1fr] lg:gap-10">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[var(--radius-card)] bg-royal p-3 lg:p-4">
            <div className="mb-3 hidden items-center gap-2 px-2 lg:flex">
              <ShieldCheck className="size-5 text-accent" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Control room</p>
                <p className="truncate text-xs text-lilac">{user.email ?? "Admin"}</p>
              </div>
            </div>
            <AdminNav />
            <div className="mt-3 hidden border-t border-white/10 pt-3 lg:block">
              <SignOutButton />
            </div>
          </div>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
