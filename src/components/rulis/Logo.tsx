import { cn } from "@/lib/utils";

export function Logo({ className, mark = false }: { className?: string; mark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display font-medium tracking-tight text-foreground", className)}>
      <span className="relative inline-flex h-7 w-10 items-center" aria-hidden="true">
        <span className="size-6 rounded-full bg-ink" />
        <span className="-ml-2.5 size-6 rounded-full border-[3.5px] border-primary bg-transparent" />
      </span>
      {!mark && <span className="text-xl font-medium leading-none tracking-[-0.03em]">rulis</span>}
    </span>
  );
}
