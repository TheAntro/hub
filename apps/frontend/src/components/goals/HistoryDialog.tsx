import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cadenceLabel, timestampLabel } from "@/lib/goals/labels";
import { PeriodBars } from "./PeriodBars";
import { useGoalDetail, useUndoCompletion } from "./api";

interface HistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goalId: string;
  taskId: string;
}

export function HistoryDialog({ open, onOpenChange, goalId, taskId }: HistoryDialogProps) {
  const detailQuery = useGoalDetail(goalId, open);
  const undo = useUndoCompletion();
  const goal = detailQuery.data;
  const task = goal?.tasks.find((candidate) => candidate.id === taskId);

  async function handleUndo(completionId: string) {
    try {
      await undo.mutateAsync({ goalId, taskId, completionId });
      toast.success("Completion undone");
    } catch {
      return;
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Completion history</DialogTitle>
          <DialogDescription>
            {task
              ? `${task.title} · ${cadenceLabel(task.cadence, task.targetCount)}`
              : "Review completed periods and undo entries."}
          </DialogDescription>
        </DialogHeader>

        {detailQuery.isPending || !goal ? (
          <div role="status" aria-label="Loading task history" className="space-y-3">
            <div className="h-16 w-full animate-pulse rounded-xl bg-muted" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-muted" />
          </div>
        ) : !task ? (
          <p className="text-sm text-mist-500">Task not found.</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-mist-500">
                Periods
              </p>
              <PeriodBars periods={task.progress.periods ?? []} cadence={task.cadence} />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-mist-500">
                Completions
              </p>
              {(task.completions ?? []).length === 0 ? (
                <p className="text-sm text-mist-500">No completions yet.</p>
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {[...(task.completions ?? [])]
                    .sort(
                      (left, right) =>
                        Date.parse(right.completedAt) - Date.parse(left.completedAt),
                    )
                    .map((completion) => (
                      <li
                        key={completion.id}
                        className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2"
                      >
                        <span className="text-sm text-mist-300">
                          {timestampLabel(completion.completedAt)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUndo(completion.id)}
                          disabled={undo.isPending || goal.status !== "active"}
                        >
                          Undo
                        </Button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
