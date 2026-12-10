import Image from "next/image";
import { cn, initials } from "@/lib/utils";
import type { Player } from "@/types";

export function PlayerAvatar({
  player,
  size = "md",
  className,
}: {
  player: Pick<Player, "name" | "photoUrl">;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const px = { sm: 40, md: 56, lg: 96, xl: 144 }[size];
  const box = {
    sm: "size-10 text-sm",
    md: "size-14 text-lg",
    lg: "size-24 text-3xl",
    xl: "size-28 text-4xl sm:size-36 sm:text-5xl",
  }[size];
  if (player.photoUrl) {
    return (
      <Image
        src={player.photoUrl}
        alt=""
        width={px}
        height={px}
        unoptimized
        className={cn("shrink-0 rounded-2xl object-cover", box, className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-2xl bg-accent font-heading text-ink", box, className)}
    >
      {initials(player.name)}
    </span>
  );
}
