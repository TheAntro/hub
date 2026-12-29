import type { Cadence } from "@/lib/db/schema";
import { periodLabel } from "@/lib/goals/labels";
import type { PeriodView } from "@/lib/goals/service";
import { cn } from "@/lib/utils";

interface PeriodBarsProps {
  periods: PeriodView[];
  cadence: Cadence;
  className?: string;
}

export function PeriodBars({ periods, cadence, className }: PeriodBarsProps) {
  if (periods.length === 0) {
    return <p className="text-xs text-muted-foreground">No periods yet</p>;
  }

  return (
    <div className={cn("flex items-end gap-1.5 overflow-x-auto pb-1", className)}>
      {periods.map((period) => {
        const complete = period.target > 0 && period.done >= period.target;
        const ratio = period.target > 0 ? Math.min(period.done / period.target, 1) : 0;
        return (
          <div
            key={period.start}
            className="flex shrink-0 flex-col items-center gap-1"
            title={`${period.done}/${period.target}`}
          >
            <div className="flex h-12 w-4 items-end overflow-hidden rounded-full bg-muted">
              <div
                className={cn("w-full rounded-full bg-primary", complete && "h-full")}
                style={
                  complete
                    ? undefined
                    : { height: `${ratio > 0 ? Math.max(ratio * 100, 8) : 0}%` }
                }
                data-complete={complete ? "true" : "false"}
              />
            </div>
            <span className="text-[10px] leading-none whitespace-nowrap text-muted-foreground">
              {periodLabel(period.start, cadence)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
