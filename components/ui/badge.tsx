import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider",
  {
    variants: {
      variant: {
        default: "bg-white/10 text-mist",
        accent: "bg-accent text-ink",
        live: "bg-white text-ink",
        outline: "border border-lilac/60 text-lilac",
        success: "bg-[#14532d] text-[#dcfce7]",
        muted: "bg-night text-lilac",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function LiveBadge({ className }: { className?: string }) {
  return (
    <Badge variant="live" className={className}>
      <span aria-hidden className="size-2 animate-live-pulse rounded-full bg-flame" />
      Live
    </Badge>
  );
}
