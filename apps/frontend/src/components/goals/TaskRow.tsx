import { useState } from "react";
import { CheckIcon, MoreHorizontalIcon, Undo2Icon } from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { GoalStatus } from "@/lib/db/schema";
import { attainmentLabel, cadenceLabel } from "@/lib/goals/labels";
import type { TaskView } from "@/lib/goals/service";
import { HistoryDialog } from "./HistoryDialog";
import { ProgressRing } from "./ProgressRing";
import { TaskDialog } from "./TaskDialog";
import { useDeleteTask, useMarkDone, useUndoCompletion } from "./api";

interface TaskRowProps {
  goalId: string;
  task: TaskView;
  goalStatus: GoalStatus;
}

export function TaskRow({ goalId, task, goalStatus }: TaskRowProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const markDone = useMarkDone();
  const undoCompletion = useUndoCompletion();
  const deleteTask = useDeleteTask();
  const current = task.progress.current;
  const lastCompletion = task.lastCompletion;
  const active = goalStatus === "active";

  async function handleDone() {
    try {
      await markDone.mutateAsync({ goalId, taskId: task.id });
    } catch {
      return;
    }
  }

  async function handleUndo(completionId: string) {
    try {
      await undoCompletion.mutateAsync({ goalId, taskId: task.id, completionId });
    } catch {
      return;
    }
  }

  async function handleDelete() {
    try {
      await deleteTask.mutateAsync({ id: task.id });
      toast.success("Task deleted");
      setDeleteOpen(false);
    } catch {
      return;
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-background/40 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-1.5">
          <ProgressRing
            done={current ? current.done : 0}
            target={current ? current.target : task.targetCount}
            size={36}
          />
          <span className="min-w-8 text-sm font-medium text-mist-300">
            {current
              ? `${current.done}/${current.target}`
              : attainmentLabel(task.progress.attainment)}
          </span>
        </div>
        <div className="min-w-0 space-y-1">
          <p className="truncate font-medium text-mist-300">{task.title}</p>
          <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs text-mist-500">
            {cadenceLabel(task.cadence, task.targetCount)}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {current && current.done > 0 && lastCompletion && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Undo completion"
            onClick={() => handleUndo(lastCompletion.id)}
            disabled={undoCompletion.isPending || !active}
          >
            <Undo2Icon />
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          onClick={handleDone}
          disabled={markDone.isPending || !active}
        >
          <CheckIcon />
          Done
        </Button>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex size-7 items-center justify-center rounded-2xl text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`Task actions for ${task.title}`}
            >
              <MoreHorizontalIcon className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => { setEditOpen(true); setMenuOpen(false); }} disabled={!active}>
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => { setHistoryOpen(true); setMenuOpen(false); }}>History</DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => { setDeleteOpen(true); setMenuOpen(false); }}
              disabled={!active}
            >
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {editOpen && (
        <TaskDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          mode="edit"
          goalId={goalId}
          task={task}
        />
      )}
      {historyOpen && (
        <HistoryDialog
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          goalId={goalId}
          taskId={task.id}
        />
      )}
      {deleteOpen && (
        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete task</DialogTitle>
              <DialogDescription>
                Delete &quot;{task.title}&quot; and all of its completions?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteOpen(false)}
                disabled={deleteTask.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={deleteTask.isPending}
              >
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
