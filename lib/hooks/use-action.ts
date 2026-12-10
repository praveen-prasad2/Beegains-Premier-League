"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { triggerRefresh } from "@/lib/hooks/use-poll";
import type { ActionResult } from "@/types";

/**
 * Runs a server action, shows a toast with its result, and tracks which
 * action is pending (by key) so the right button shows a busy state.
 */
export function useActionRunner() {
  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const run = useCallback(
    <T,>(key: string, action: () => Promise<ActionResult<T>>, opts: { quiet?: boolean; onSuccess?: (r: ActionResult<T>) => void } = {}) => {
      setPendingKey(key);
      startTransition(async () => {
        try {
          const result = await action();
          if (result.ok) {
            if (!opts.quiet && result.message) toast.success(result.message);
            opts.onSuccess?.(result);
          } else {
            toast.error(result.error);
          }
        } catch {
          toast.error("Could not reach the server. Check your connection and try again.");
        } finally {
          setPendingKey(null);
          triggerRefresh(); // live views pick up the change immediately
        }
      });
    },
    [],
  );

  return { run, isPending, pendingKey };
}
