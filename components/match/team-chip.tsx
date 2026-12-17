import { cn, textOn } from "@/lib/utils";

/** Team logo, or a team-coloured square with the team initial (white text: AA on all team colours). */
export function TeamChip({
  initial,
  color,
  logo,
  size = "md",
  className,
}: {
  initial: string;
  color?: string | null;
  logo?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = {
    sm: "size-8 text-base rounded-lg",
    md: "size-11 text-xl rounded-xl",
    lg: "size-14 text-3xl rounded-2xl",
    xl: "size-24 text-6xl rounded-3xl",
  };
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small static logo, no optimisation needed
      <img src={logo} alt="" aria-hidden className={cn("shrink-0 object-contain", sizes[size], className)} />
    );
  }
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center font-heading ring-1 ring-inset ring-white/30", sizes[size], className)}
      style={{ backgroundColor: color ?? "#573499", color: textOn(color) }}
    >
      {initial}
    </span>
  );
}

/** "Leading: Team A" style pill in the team colour. */
export function TeamPill({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-3 py-1 text-sm font-bold ring-1 ring-white/40", className)}
      style={{ backgroundColor: color, color: textOn(color) }}
    >
      {name}
    </span>
  );
}
