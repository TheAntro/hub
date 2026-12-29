import { vi } from "vitest";
import type { Cadence, GoalStatus } from "@/lib/db/schema";
import type {
  CompletionView,
  GoalView,
  PeriodView,
  TaskView,
} from "@/lib/goals/service";

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export const fakeClient = {
  goals: {
    $get: vi.fn(),
    $post: vi.fn(),
    ":id": {
      $get: vi.fn(),
      $patch: vi.fn(),
      close: { $post: vi.fn() },
      continue: { $post: vi.fn() },
    },
    ":goalId": {
      tasks: { $post: vi.fn() },
    },
  },
  tasks: {
    ":id": {
      $patch: vi.fn(),
      $delete: vi.fn(),
      completions: {
        $post: vi.fn(),
        ":completionId": { $delete: vi.fn() },
      },
    },
  },
};

export function resetFakeClient(): void {
  fakeClient.goals.$get.mockReset();
  fakeClient.goals.$post.mockReset();
  fakeClient.goals[":id"].$get.mockReset();
  fakeClient.goals[":id"].$patch.mockReset();
  fakeClient.goals[":id"].close.$post.mockReset();
  fakeClient.goals[":id"].continue.$post.mockReset();
  fakeClient.goals[":goalId"].tasks.$post.mockReset();
  fakeClient.tasks[":id"].$patch.mockReset();
  fakeClient.tasks[":id"].$delete.mockReset();
  fakeClient.tasks[":id"].completions.$post.mockReset();
  fakeClient.tasks[":id"].completions[":completionId"].$delete.mockReset();
}

export function makePeriod(overrides: Partial<PeriodView> = {}): PeriodView {
  return {
    start: "2026-12-27T22:00:00.000Z",
    end: "2027-01-03T22:00:00.000Z",
    done: 0,
    target: 3,
    capped: 0,
    closed: false,
    ...overrides,
  };
}

interface MakeTaskInput {
  id?: string;
  title?: string;
  cadence?: Cadence;
  targetCount?: number;
  done?: number;
  totalDone?: number;
  attainment?: number | null;
  lastCompletion?: CompletionView | null;
  periods?: PeriodView[];
  completions?: CompletionView[];
  withCurrent?: boolean;
}

export function makeTask(input: MakeTaskInput = {}): TaskView {
  const target = input.targetCount ?? 3;
  const done = input.done ?? 0;
  const task: TaskView = {
    id: input.id ?? "task-1",
    title: input.title ?? "Run",
    cadence: input.cadence ?? "weekly",
    targetCount: target,
    progress: {
      totalDone: input.totalDone ?? done,
      hit: 0,
      expected: 0,
      attainment: input.attainment ?? null,
      current:
        input.withCurrent === false
          ? null
          : {
              start: "2026-12-27T22:00:00.000Z",
              end: "2027-01-03T22:00:00.000Z",
              done,
              target,
            },
    },
    lastCompletion: input.lastCompletion ?? null,
  };
  if (input.periods) {
    task.progress.periods = input.periods;
  }
  if (input.completions) {
    task.completions = input.completions;
  }
  return task;
}

interface MakeGoalInput {
  id?: string;
  title?: string;
  description?: string | null;
  startDate?: string;
  endDate?: string;
  status?: GoalStatus;
  closedAt?: string | null;
  reviewDue?: boolean;
  tasks?: TaskView[];
}

export function makeGoal(input: MakeGoalInput = {}): GoalView {
  const now = new Date();
  return {
    id: input.id ?? "goal-1",
    title: input.title ?? "Marathon",
    description: input.description ?? null,
    startDate: input.startDate ?? now.toISOString(),
    endDate: input.endDate ?? new Date(now.getTime() + 90 * 86_400_000).toISOString(),
    status: input.status ?? "active",
    closedAt: input.closedAt ?? null,
    reviewDue: input.reviewDue ?? false,
    tasks: input.tasks ?? [],
  };
}
