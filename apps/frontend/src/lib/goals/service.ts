import type { Database } from "@/lib/db/client";
import {
  getGoal,
  listCompletionsByTaskIds,
  listGoals,
  listTasksByGoal,
} from "@/lib/db/goals";
import type {
  Cadence,
  GoalRow,
  GoalStatus,
  TaskCompletionRow,
  TaskRow,
} from "@/lib/db/schema";
import { computeTaskProgress } from "./progress";

export interface PeriodView {
  start: string;
  end: string;
  done: number;
  target: number;
  capped: number;
  closed: boolean;
}

export interface CurrentProgressView {
  start: string;
  end: string;
  done: number;
  target: number;
}

export interface TaskProgressView {
  totalDone: number;
  hit: number;
  expected: number;
  attainment: number | null;
  current: CurrentProgressView | null;
  periods?: PeriodView[];
}

export interface CompletionView {
  id: string;
  completedAt: string;
}

export interface TaskView {
  id: string;
  title: string;
  cadence: Cadence;
  targetCount: number;
  progress: TaskProgressView;
  lastCompletion: CompletionView | null;
  completions?: CompletionView[];
}

export interface GoalView {
  id: string;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string;
  status: GoalStatus;
  closedAt: string | null;
  reviewDue: boolean;
  tasks: TaskView[];
}

export function buildGoalView(
  goal: GoalRow,
  tasks: TaskRow[],
  completions: TaskCompletionRow[],
  now: Date,
  detail: boolean,
): GoalView {
  const completionsByTask = new Map<string, TaskCompletionRow[]>();
  for (const completion of completions) {
    const existing = completionsByTask.get(completion.taskId);
    if (existing) {
      existing.push(completion);
    } else {
      completionsByTask.set(completion.taskId, [completion]);
    }
  }

  const taskViews: TaskView[] = tasks.map((task) => {
    const taskCompletions = completionsByTask.get(task.id) ?? [];
    const progress = computeTaskProgress({
      cadence: task.cadence,
      targetCount: task.targetCount,
      windowStart: goal.startDate,
      windowEnd: goal.endDate,
      now,
      completions: taskCompletions.map((completion) => completion.completedAt),
    });

    const progressView: TaskProgressView = {
      totalDone: progress.totalDone,
      hit: progress.hit,
      expected: progress.expected,
      attainment: progress.attainment,
      current: progress.current
        ? {
            start: progress.current.start.toISOString(),
            end: progress.current.end.toISOString(),
            done: progress.current.done,
            target: progress.current.target,
          }
        : null,
    };

    const inWindowCompletions = taskCompletions.filter((completion) => {
      const time = completion.completedAt.getTime();
      return time >= goal.startDate.getTime() && time < goal.endDate.getTime();
    });
    const latestCompletion = inWindowCompletions.reduce<TaskCompletionRow | null>(
      (latest, completion) =>
        !latest || completion.completedAt.getTime() >= latest.completedAt.getTime()
          ? completion
          : latest,
      null,
    );

    const taskView: TaskView = {
      id: task.id,
      title: task.title,
      cadence: task.cadence,
      targetCount: task.targetCount,
      progress: progressView,
      lastCompletion: latestCompletion
        ? { id: latestCompletion.id, completedAt: latestCompletion.completedAt.toISOString() }
        : null,
    };

    if (detail) {
      progressView.periods = progress.periods.map((period) => ({
        start: period.start.toISOString(),
        end: period.end.toISOString(),
        done: period.done,
        target: period.target,
        capped: period.capped,
        closed: period.closed,
      }));
      taskView.completions = taskCompletions.map((completion) => ({
        id: completion.id,
        completedAt: completion.completedAt.toISOString(),
      }));
    }

    return taskView;
  });

  return {
    id: goal.id,
    title: goal.title,
    description: goal.description,
    startDate: goal.startDate.toISOString(),
    endDate: goal.endDate.toISOString(),
    status: goal.status,
    closedAt: goal.closedAt ? goal.closedAt.toISOString() : null,
    reviewDue: goal.status === "active" && now.getTime() >= goal.endDate.getTime(),
    tasks: taskViews,
  };
}

export async function listGoalViews(db: Database, userId: string): Promise<GoalView[]> {
  const goalRows = await listGoals(db, userId);
  if (goalRows.length === 0) {
    return [];
  }

  const taskLists = await Promise.all(goalRows.map((goal) => listTasksByGoal(db, goal.id)));
  const allTaskIds = taskLists.flatMap((taskList) => taskList.map((task) => task.id));
  const completions = await listCompletionsByTaskIds(db, allTaskIds);
  const now = new Date();

  const views = goalRows.map((goal, index) =>
    buildGoalView(goal, taskLists[index] ?? [], completions, now, false),
  );

  const active = views
    .filter((view) => view.status === "active")
    .sort((left, right) => Date.parse(left.endDate) - Date.parse(right.endDate));
  const accomplished = views
    .filter((view) => view.status === "accomplished")
    .sort((left, right) => {
      const leftTime = left.closedAt ? Date.parse(left.closedAt) : 0;
      const rightTime = right.closedAt ? Date.parse(right.closedAt) : 0;
      return rightTime - leftTime;
    });

  return [...active, ...accomplished];
}

export async function getGoalView(
  db: Database,
  userId: string,
  goalId: string,
): Promise<GoalView | null> {
  const goal = await getGoal(db, userId, goalId);
  if (!goal) {
    return null;
  }
  const tasks = await listTasksByGoal(db, goal.id);
  const completions = await listCompletionsByTaskIds(db, tasks.map((task) => task.id));
  return buildGoalView(goal, tasks, completions, new Date(), true);
}
