import { cn } from "@/lib/utils";

export function SectionHeading({
  eyebrow,
  title,
  id,
  className,
  children,
  as: Tag = "h2",
}: {
  eyebrow?: string;
  title: string;
  id?: string;
  className?: string;
  children?: React.ReactNode;
  as?: "h1" | "h2";
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8", className)}>
      <div>
        {eyebrow ? (
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
        ) : null}
        <Tag id={id} className="font-heading text-4xl text-white sm:text-5xl">
          {title}
        </Tag>
      </div>
      {children}
    </div>
  );
}
