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
import type { GoalView } from "@/lib/goals/service";
import { GoalApiError, errorText, useCreateGoal, useUpdateGoal } from "./api";

interface GoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  goal?: GoalView;
}

const DURATIONS = [1, 2, 3, 4, 5, 6];
const inputClass =
  "w-full rounded-2xl border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";
const labelClass = "text-sm font-medium text-mist-300";

function monthLabel(months: number): string {
  return `${months} ${months === 1 ? "month" : "months"}`;
}

export function GoalDialog({ open, onOpenChange, mode, goal }: GoalDialogProps) {
  const [title, setTitle] = useState(mode === "edit" ? goal?.title ?? "" : "");
  const [description, setDescription] = useState(
    mode === "edit" ? goal?.description ?? "" : "",
  );
  const [durationMonths, setDurationMonths] = useState(3);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [serverIssues, setServerIssues] = useState<string[]>([]);
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const pending = createGoal.isPending || updateGoal.isPending;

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
      const trimmedDescription = description.trim() || null;
      if (mode === "create") {
        await createGoal.mutateAsync({
          title: trimmedTitle,
          description: trimmedDescription,
          durationMonths,
        });
        toast.success("Goal created");
      } else if (goal) {
        await updateGoal.mutateAsync({
          id: goal.id,
          title: trimmedTitle,
          description: trimmedDescription,
        });
        toast.success("Goal updated");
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
            <DialogTitle>{mode === "create" ? "New goal" : "Edit goal"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-2">
            <label htmlFor="goal-title" className={labelClass}>
              Title
            </label>
            <input
              id="goal-title"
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
            <label htmlFor="goal-description" className={labelClass}>
              Description
            </label>
            <textarea
              id="goal-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={`${inputClass} min-h-20 resize-y`}
            />
          </div>

          {mode === "create" && (
            <div className="space-y-2">
              <label htmlFor="goal-duration" className={labelClass}>
                Duration
              </label>
              <Select
                value={String(durationMonths)}
                onValueChange={(value) => setDurationMonths(Number(value))}
              >
                <SelectTrigger id="goal-duration" aria-label="Duration">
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
          )}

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
              {mode === "create" ? "Create goal" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
