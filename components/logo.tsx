import { cn } from "@/lib/utils";
import { Flame } from "lucide-react";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blaze-400 to-blaze-600 shadow-[0_6px_24px_-4px_rgba(242,92,5,0.6)]">
        <Flame className="h-5 w-5 text-white" strokeWidth={2.5} />
        <div className="absolute inset-0 rounded-lg ring-1 ring-inset ring-white/20" />
      </div>
      <div className="flex flex-col leading-none">
        <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-blaze-200/80">
          Brick
        </span>
        <span className="text-lg font-bold tracking-tight text-foreground">
          Blaze
        </span>
      </div>
    </div>
  );
}
