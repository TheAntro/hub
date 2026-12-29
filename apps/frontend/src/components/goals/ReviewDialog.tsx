import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  attainmentLabel,
  cadenceLabel,
  dateLabel,
  windowLabel,
} from "@/lib/goals/labels";
import { PeriodBars } from "./PeriodBars";
import { useCloseGoal, useContinueGoal, useGoalDetail } from "./api";

interface ReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goalId: string;
}

const DURATIONS = [1, 2, 3, 4, 5, 6];

function monthLabel(months: number): string {
  return `${months} ${months === 1 ? "month" : "months"}`;
}

export function ReviewDialog({ open, onOpenChange, goalId }: ReviewDialogProps) {
  const [durationMonths, setDurationMonths] = useState(1);
  const durationRef = useRef(1);
  const detailQuery = useGoalDetail(goalId, open);
  const closeGoal = useCloseGoal();
  const continueGoal = useContinueGoal();
  const pending = closeGoal.isPending || continueGoal.isPending;
  const goal = detailQuery.data;

  async function handleClose() {
    try {
      await closeGoal.mutateAsync({ id: goalId });
      toast.success("Goal closed");
      onOpenChange(false);
    } catch {
      return;
    }
  }

  async function handleContinue() {
    try {
      await continueGoal.mutateAsync({ id: goalId, durationMonths: durationRef.current });
      toast.success("Goal continued");
      onOpenChange(false);
    } catch {
      return;
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Review goal</DialogTitle>
        </DialogHeader>

        {detailQuery.isPending || !goal ? (
          <div role="status" aria-label="Loading goal details" className="space-y-3">
            <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-20 w-full animate-pulse rounded-xl bg-muted" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-mist-300">{goal.title}</h3>
              <p className="text-sm text-mist-500">
                {windowLabel(goal.endDate, new Date())} · Ends {dateLabel(goal.endDate)}
              </p>
            </div>

            {goal.tasks.length === 0 ? (
              <p className="text-sm text-mist-500">No tasks were added to this goal.</p>
            ) : (
              <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                {goal.tasks.map((task) => (
                  <div key={task.id} className="space-y-2 rounded-2xl border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-mist-300">{task.title}</p>
                        <span className="text-xs text-mist-500">
                          {cadenceLabel(task.cadence, task.targetCount)}
                        </span>
                      </div>
                      <span className="text-sm font-medium text-mist-300">
                        {attainmentLabel(task.progress.attainment)}
                      </span>
                    </div>
                    <PeriodBars
                      periods={task.progress.periods ?? []}
                      cadence={task.cadence}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex-col gap-3 sm:flex-col sm:items-stretch">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={handleClose}
              disabled={pending || !goal}
            >
              Close goal
            </Button>
            <div className="flex items-end gap-2">
              <div className="space-y-1">
                <label htmlFor="continue-duration" className="text-xs text-mist-500">
                  Continue for
                </label>
                <Select
                  value={String(durationMonths)}
                  onValueChange={(value) => {
                    const next = Number(value);
                    durationRef.current = next;
                    setDurationMonths(next);
                  }}
                >
                  <SelectTrigger id="continue-duration" aria-label="Continue duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DURATIONS.map((months) => (
                      <SelectItem key={months} value={String(months)}>
                        {monthLabel(months)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="button" onClick={handleContinue} disabled={pending || !goal}>
                Continue
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
