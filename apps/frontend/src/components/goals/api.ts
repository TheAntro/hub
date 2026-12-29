import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { Cadence } from "@/lib/db/schema";
import type { GoalView } from "@/lib/goals/service";
import { client } from "@/lib/api";

export class GoalApiError extends Error {
  readonly code: string;
  readonly issues?: string[];

  constructor(code: string, issues?: string[]) {
    super(code);
    this.name = "GoalApiError";
    this.code = code;
    this.issues = issues;
  }
}

export function errorText(errorCode: string, issues?: string[]): string {
  switch (errorCode) {
    case "goal_closed":
      return "This goal is already closed";
    case "goal_window_ended":
      return "The goal's set time has ended - continue it to keep tracking";
    case "not_found":
      return "Not found";
    case "invalid_request":
      return issues && issues.length > 0 ? issues.join("; ") : "Invalid request";
    default:
      return "Something went wrong";
  }
}

function toastError(error: unknown): void {
  if (error instanceof GoalApiError) {
    toast.error(errorText(error.code, error.issues));
  } else {
    toast.error(errorText("unknown"));
  }
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
      issues?: string[];
    };
    throw new GoalApiError(body.error ?? "unknown", body.issues);
  }
  return (await response.json()) as T;
}

function applyGoal(queryClient: QueryClient, goal: GoalView): void {
  queryClient.setQueryData<GoalView[]>(["goals"], (goals) => {
    if (!goals) {
      return goals;
    }
    const merged = goals.some((existing) => existing.id === goal.id)
      ? goals.map((existing) => (existing.id === goal.id ? goal : existing))
      : [...goals, goal];
    const active = merged
      .filter((existing) => existing.status === "active")
      .sort((left, right) => Date.parse(left.endDate) - Date.parse(right.endDate));
    const accomplished = merged
      .filter((existing) => existing.status === "accomplished")
      .sort((left, right) => {
        const leftTime = left.closedAt ? Date.parse(left.closedAt) : 0;
        const rightTime = right.closedAt ? Date.parse(right.closedAt) : 0;
        return rightTime - leftTime;
      });
    return [...active, ...accomplished];
  });
  if (queryClient.getQueryData(["goal", goal.id]) !== undefined) {
    queryClient.setQueryData(["goal", goal.id], goal);
  }
}

function bumpTask(goal: GoalView, taskId: string): GoalView {
  return {
    ...goal,
    tasks: goal.tasks.map((task) =>
      task.id === taskId
        ? {
            ...task,
            progress: {
              ...task.progress,
              totalDone: task.progress.totalDone + 1,
              current: task.progress.current
                ? { ...task.progress.current, done: task.progress.current.done + 1 }
                : null,
            },
          }
        : task,
    ),
  };
}

export function useGoals() {
  return useQuery({
    queryKey: ["goals"],
    queryFn: async () => {
      const response = await client.goals.$get();
      const data = await readJson<{ goals: GoalView[] }>(response);
      return data.goals;
    },
  });
}

export function useGoalDetail(goalId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["goal", goalId],
    enabled: goalId !== null && enabled,
    queryFn: async () => {
      const response = await client.goals[":id"].$get({ param: { id: goalId! } });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
  });
}

export function useCreateGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      title: string;
      description: string | null;
      durationMonths: number;
    }) => {
      const response = await client.goals.$post({ json: input });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useUpdateGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      title: string;
      description: string | null;
    }) => {
      const response = await client.goals[":id"].$patch({
        param: { id: input.id },
        json: { title: input.title, description: input.description },
      });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useCloseGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => {
      const response = await client.goals[":id"].close.$post({ param: { id: input.id } });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useContinueGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; durationMonths: number }) => {
      const response = await client.goals[":id"].continue.$post({
        param: { id: input.id },
        json: { durationMonths: input.durationMonths },
      });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useAddTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      goalId: string;
      title: string;
      cadence: Cadence;
      targetCount: number;
    }) => {
      const response = await client.goals[":goalId"].tasks.$post({
        param: { goalId: input.goalId },
        json: {
          title: input.title,
          cadence: input.cadence,
          targetCount: input.targetCount,
        },
      });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      title?: string;
      cadence?: Cadence;
      targetCount?: number;
    }) => {
      const { id, ...patch } = input;
      const response = await client.tasks[":id"].$patch({
        param: { id },
        json: patch,
      });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => {
      const response = await client.tasks[":id"].$delete({ param: { id: input.id } });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}

export function useMarkDone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { goalId: string; taskId: string }) => {
      const response = await client.tasks[":id"].completions.$post({
        param: { id: input.taskId },
      });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ["goals"] });
      await queryClient.cancelQueries({ queryKey: ["goal", input.goalId] });
      const list = queryClient.getQueryData<GoalView[]>(["goals"]);
      const detail = queryClient.getQueryData<GoalView>(["goal", input.goalId]);
      queryClient.setQueryData<GoalView[]>(["goals"], (goals) =>
        goals
          ? goals.map((goal) =>
              goal.id === input.goalId ? bumpTask(goal, input.taskId) : goal,
            )
          : goals,
      );
      if (detail) {
        queryClient.setQueryData(["goal", input.goalId], bumpTask(detail, input.taskId));
      }
      return { list, detail };
    },
    onError: (error, input, context) => {
      if (context) {
        queryClient.setQueryData(["goals"], context.list);
        if (context.detail !== undefined) {
          queryClient.setQueryData(["goal", input.goalId], context.detail);
        }
      }
      toastError(error);
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
  });
}

export function useUndoCompletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      goalId: string;
      taskId: string;
      completionId: string;
    }) => {
      const response = await client.tasks[":id"].completions[":completionId"].$delete({
        param: { id: input.taskId, completionId: input.completionId },
      });
      const data = await readJson<{ goal: GoalView }>(response);
      return data.goal;
    },
    onSuccess: (goal) => applyGoal(queryClient, goal),
    onError: toastError,
  });
}
