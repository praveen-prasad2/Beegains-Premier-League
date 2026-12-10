"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { cn } from "@/lib/utils";

/** Counts down to `endsAt`; the server resets it on every bid. */
export function Countdown({ endsAt, seconds }: { endsAt: number | null; seconds: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  if (!endsAt) return null;
  // Clamp to guard against clock differences between devices.
  const left = Math.max(0, Math.min(seconds, Math.ceil((endsAt - now) / 1000)));
  const done = left === 0;

  return (
    <span
      role="timer"
      aria-label={done ? "Time is up" : `${left} seconds left`}
      className={cn(
        "inline-flex min-h-9 items-center gap-2 rounded-full px-3 font-heading text-xl tabular-nums",
        done ? "bg-flame text-white" : left <= 3 ? "bg-accent text-ink" : "bg-white/10 text-white",
      )}
    >
      <Timer className="size-4" aria-hidden />
      {done ? "Time's up" : `${left}s`}
    </span>
  );
}
