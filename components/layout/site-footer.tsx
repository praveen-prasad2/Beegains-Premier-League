import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { SEASON } from "@/lib/season";

export function SiteFooter() {
  return (
    <footer className="bg-night">
      <div className="container-page flex flex-col items-start gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
          <Logo width={96} height={41} className="w-24" />
          <p className="max-w-md text-sm text-lilac">
            {SEASON.name} · {SEASON.season} — Organised by {SEASON.organiser}
          </p>
        </div>
        <div className="flex flex-col gap-2 text-sm text-lilac sm:items-end">
          <Link href="/login" className="rounded underline-offset-4 hover:text-white hover:underline">
            Admin sign in
          </Link>
          <p>© {new Date().getFullYear()} {SEASON.organiser}</p>
        </div>
      </div>
    </footer>
  );
}
