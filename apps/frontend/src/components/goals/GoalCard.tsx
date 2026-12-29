import { useState } from "react";
import { ChevronDownIcon, MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { windowLabel } from "@/lib/goals/labels";
import type { GoalView } from "@/lib/goals/service";
import { GoalDialog } from "./GoalDialog";
import { ReviewDialog } from "./ReviewDialog";
import { TaskDialog } from "./TaskDialog";
import { TaskRow } from "./TaskRow";

interface GoalCardProps {
  goal: GoalView;
}

export function GoalCard({ goal }: GoalCardProps) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [editGoalOpen, setEditGoalOpen] = useState(false);
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const active = goal.status === "active";

  return (
    <Collapsible defaultOpen={active}>
      <Card className={active ? undefined : "opacity-75"}>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <CollapsibleTrigger className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left">
              <div className="min-w-0 space-y-1">
                <CardTitle className="text-base font-semibold text-mist-300">
                  {goal.title}
                </CardTitle>
                {goal.description && (
                  <CardDescription className="text-mist-500">{goal.description}</CardDescription>
                )}
                <p className="text-xs text-mist-500">{windowLabel(goal.endDate, new Date())}</p>

              </div>
              <ChevronDownIcon className="mt-1 size-4 shrink-0 text-mist-500" />
            </CollapsibleTrigger>

            <div className="flex items-center gap-2">
              {goal.reviewDue && (
                <>
                  <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-300">
                    Time to review
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setReviewOpen(true)}
                  >
                    Review
                  </Button>
                </>
              )}
              <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex size-7 items-center justify-center rounded-2xl text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Goal actions for ${goal.title}`}
                  >
                    <MoreHorizontalIcon className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => { setEditGoalOpen(true); setMenuOpen(false); }} disabled={!active}>
                    Edit goal
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => { setReviewOpen(true); setMenuOpen(false); }}>Review</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-3">
            {goal.tasks.length === 0 ? (
              <p className="text-sm text-mist-500">
                No tasks yet.
              </p>
            ) : (
              goal.tasks.map((task) => (
                <TaskRow key={task.id} goalId={goal.id} task={task} goalStatus={goal.status} />
              ))
            )}
            {active && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddTaskOpen(true)}
              >
                Add task
              </Button>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>

      {reviewOpen && (
        <ReviewDialog open={reviewOpen} onOpenChange={setReviewOpen} goalId={goal.id} />
      )}
      {editGoalOpen && (
        <GoalDialog
          open={editGoalOpen}
          onOpenChange={setEditGoalOpen}
          mode="edit"
          goal={goal}
        />
      )}
      {addTaskOpen && (
        <TaskDialog
          open={addTaskOpen}
          onOpenChange={setAddTaskOpen}
          mode="create"
          goalId={goal.id}
        />
      )}
    </Collapsible>
  );
}
