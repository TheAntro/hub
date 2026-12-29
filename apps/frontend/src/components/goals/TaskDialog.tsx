import { useState, type FormEvent } from "react";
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
import { Slider } from "@/components/ui/slider";
import type { Cadence } from "@/lib/db/schema";
import { cadenceLabel } from "@/lib/goals/labels";
import type { TaskView } from "@/lib/goals/service";
import { GoalApiError, errorText, useAddTask, useUpdateTask } from "./api";

interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  goalId: string;
  task?: TaskView;
}

const inputClass =
  "w-full rounded-2xl border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";
const labelClass = "text-sm font-medium text-mist-300";

export function TaskDialog({ open, onOpenChange, mode, goalId, task }: TaskDialogProps) {
  const [title, setTitle] = useState(mode === "edit" ? task?.title ?? "" : "");
  const [cadence, setCadence] = useState<Cadence>(
    mode === "edit" && task ? task.cadence : "weekly",
  );
  const maxTarget = cadence === "weekly" ? 7 : 4;
  const [targetCount, setTargetCount] = useState(
    mode === "edit" && task ? task.targetCount : 3,
  );
  const [titleError, setTitleError] = useState<string | null>(null);
  const [serverIssues, setServerIssues] = useState<string[]>([]);
  const addTask = useAddTask();
  const updateTask = useUpdateTask();
  const pending = addTask.isPending || updateTask.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError("Title is required");
      return;
    }
    setTitleError(null);
    setServerIssues([]);
    try {
      if (mode === "create") {
        await addTask.mutateAsync({
          goalId,
          title: trimmedTitle,
          cadence,
          targetCount,
        });
        toast.success("Task added");
      } else if (task) {
        await updateTask.mutateAsync({
          id: task.id,
          title: trimmedTitle,
          cadence,
          targetCount,
        });
        toast.success("Task updated");
      }
      onOpenChange(false);
    } catch (error) {
      if (error instanceof GoalApiError) {
        setServerIssues(
          error.code === "invalid_request" && error.issues?.length
            ? error.issues
            : [errorText(error.code, error.issues)],
        );
      } else {
        setServerIssues([errorText("unknown")]);
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{mode === "create" ? "Add task" : "Edit task"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-2">
            <label htmlFor="task-title" className={labelClass}>
              Title
            </label>
            <input
              id="task-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={inputClass}
              aria-invalid={titleError ? true : undefined}
              autoFocus
            />
            {titleError && (
              <p role="alert" className="text-sm text-destructive">
                {titleError}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="task-cadence" className={labelClass}>
              Cadence
            </label>
            <Select
              value={cadence}
              onValueChange={(value) => {
                const next = value as Cadence;
                setCadence(next);
                setTargetCount((prev) => Math.min(prev, next === "weekly" ? 7 : 4));
              }}
            >
              <SelectTrigger id="task-cadence" aria-label="Cadence">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="task-target" className={labelClass}>
                Target count
              </label>
              <span className="text-sm text-mist-500">
                {cadenceLabel(cadence, targetCount)}
              </span>
            </div>
            <Slider
              aria-label="Target count"
              min={1}
              max={maxTarget}
              step={1}
              value={[targetCount]}
              onValueChange={(values) => setTargetCount(values[0] ?? 1)}
            />
          </div>

          {serverIssues.length > 0 && (
            <div role="alert" className="space-y-1 rounded-xl border border-destructive/40 p-3">
              {serverIssues.map((issue) => (
                <p key={issue} className="text-sm text-destructive">
                  {issue}
                </p>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {mode === "create" ? "Add task" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
