import { cn } from "@/lib/utils";

export function EmptyState({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("rounded-2xl border border-dashed border-lilac/30 px-4 py-8 text-center text-lilac", className)}>
      {children}
    </p>
  );
}
