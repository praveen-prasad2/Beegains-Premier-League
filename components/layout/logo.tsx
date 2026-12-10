"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The BCL wordmark (white, transparent PNG): always place it on a dark background.
 * Falls back to a text wordmark until /public/bcl-logo.png is added.
 */
export function Logo({
  className,
  width = 120,
  height = 48,
  priority,
}: {
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        className={cn("font-heading text-white", className)}
        style={{ fontSize: height * 0.8 }}
        role="img"
        aria-label="BCL – Beegains Cricket League"
      >
        BCL
      </span>
    );
  }
  return (
    <Image
      src="/bcl-logo.png"
      alt="BCL – Beegains Cricket League"
      width={width}
      height={height}
      priority={priority}
      onError={() => setFailed(true)}
      className={cn("h-auto object-contain", className)}
    />
  );
}
