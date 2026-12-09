import { cn } from "@/lib/utils";
import logoAsset from "@/assets/rulis-logo.png.asset.json";

export function Logo({ className, mark = false }: { className?: string; mark?: boolean }) {
  return (
    <span className={cn("inline-flex h-7 shrink-0 items-center", mark ? "w-7" : "w-[83.40625px]", className)}>
      <img
        src={mark ? "/favicon.png" : logoAsset.url}
        alt="RULIS"
        width={mark ? 28 : 83.40625}
        height={28}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
