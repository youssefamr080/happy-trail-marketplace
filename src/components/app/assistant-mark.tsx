import { cn } from "@/lib/utils";

/** E-store assistant identity: the warehouse "E" tag with the hazard stripe used across the app. */
export function AssistantMark({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-ink font-display text-base font-bold text-warning",
        className,
      )}
    >
      <span className="relative z-10 leading-none">E</span>
      <span className="hazard-stripes absolute inset-x-0 bottom-0 h-1.5" />
    </div>
  );
}
