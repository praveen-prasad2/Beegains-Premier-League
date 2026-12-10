"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The BCL wordmark (white on transparent, /public/bcl-logo.webp, trimmed from bcl-logo.png): use on dark backgrounds.
 * Falls back to a text wordmark if the image fails to load.
 */
export function Logo({
  className,
  width = 120,
  height = 51,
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
      src="/bcl-logo.webp"
      alt="BCL – Beegains Cricket League"
      width={width}
      height={height}
      priority={priority}
      onError={() => setFailed(true)}
      className={cn("h-auto object-contain", className)}
    />
  );
}
