"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionRunner } from "@/lib/hooks/use-action";
import type { ActionResult } from "@/types";

export function DeleteButton({ label, action }: { label: string; action: () => Promise<ActionResult> }) {
  const { run, isPending } = useActionRunner();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Delete ${label}`}
      disabled={isPending}
      onClick={() => {
        if (window.confirm(`Delete ${label}? This can't be undone.`)) run("delete", action);
      }}
    >
      <Trash2 />
    </Button>
  );
}
