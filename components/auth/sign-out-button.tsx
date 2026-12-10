"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/actions/auth";

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await logout();
        router.replace("/");
        router.refresh();
      }}
    >
      <LogOut aria-hidden /> Sign out
    </Button>
  );
}
