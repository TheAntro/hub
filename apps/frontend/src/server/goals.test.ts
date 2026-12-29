import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { env } from "cloudflare:workers";
import { app as apiApp } from "@/server";
import { withUser } from "./auth";
import { FakeSession } from "@/test/fake-session";
import { writeAuth } from "@/lib/auth/session";
import type { AuthEnv, AuthRecord } from "@/lib/auth/user";
import { getDatabase } from "@/lib/db/client";
import {
  addCompletion,
  addTask,
  closeGoal,
  createGoal,
  getGoal,
  listCompletionsByTaskIds,
  listTasksByGoal,
} from "@/lib/db/goals";
import type { GoalView } from "@/lib/goals/service";
import { APP_TIMEZONE, addMonths } from "@/lib/goals/time";

const testState = vi.hoisted(() => ({
  session: undefined as unknown,
  setSharedLocalsUser: vi.fn(),
}));

vi.mock("@/lib/auth/bridge", () => ({
  getSession: () => testState.session,
  setSharedLocalsUser: (_c: unknown, user: unknown) => testState.setSharedLocalsUser(user),
  attachSessionCookies: async (_c: unknown, next: () => Promise<void>) => {
    await next();
  },
}));

vi.mock("@/lib/auth/config", () => ({
  getAuthConfig: () => {
    throw new Error("auth config is not used in goal route tests");
  },
}));

function makeRecord(userId = "user-1"): AuthRecord {
  return {
    user: {
      id: userId,
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: null,
      username: "ada",
    },
    idToken: "id-token",
  };
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("goal routes", () => {
  let app: Hono<AuthEnv>;
  let session: FakeSession;

  beforeAll(() => {
    app = new Hono<AuthEnv>();
    app.use(withUser);
    app.route("/api", apiApp);
  });

  beforeEach(async () => {
    session = new FakeSession();
    testState.session = session;
    testState.setSharedLocalsUser.mockReset();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM task_completions"),
      env.DB.prepare("DELETE FROM tasks"),
      env.DB.prepare("DELETE FROM goals"),
      env.DB.prepare("DELETE FROM user_identities"),
      env.DB.prepare("DELETE FROM users"),
      env.DB.prepare("INSERT INTO users (id, created_at, updated_at) VALUES (?, ?, ?)").bind(
        "user-1",
        0,
        0,
      ),
      env.DB.prepare("INSERT INTO users (id, created_at, updated_at) VALUES (?, ?, ?)").bind(
        "user-2",
        0,
        0,
      ),
    ]);
  });

  async function signIn(record = makeRecord()) {
    await writeAuth(session, record);
  }

  function postJson(path: string, body: unknown) {
    return app.request(`https://app.test${path}`, jsonRequest("POST", body));
  }

  function patchJson(path: string, body: unknown) {
    return app.request(`https://app.test${path}`, jsonRequest("PATCH", body));
  }

  async function readGoal(response: Response): Promise<GoalView> {
    const data = (await response.json()) as { goal: GoalView };
    return data.goal;
  }

  async function createGoalViaApi(body: Record<string, unknown> = { title: "Goal", durationMonths: 1 }) {
    const response = await postJson("/api/goals", body);
    return { response, goal: await readGoal(response) };
  }

  it("rejects signed-out requests with 401", async () => {
    const response = await app.request("https://app.test/api/goals");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("creates an active goal and computes its end date from the duration", async () => {
    await signIn();
    const response = await postJson("/api/goals", {
      title: "Run a marathon",
      description: "Build a base",
      durationMonths: 3,
    });

    expect(response.status).toBe(201);
    const goal = await readGoal(response);
    expect(goal).toMatchObject({
      title: "Run a marathon",
      description: "Build a base",
      status: "active",
      closedAt: null,
      reviewDue: false,
      tasks: [],
    });
    expect(goal.id).toBeTruthy();
    expect(new Date(goal.endDate).toISOString()).toBe(
      addMonths(new Date(goal.startDate), 3, APP_TIMEZONE).toISOString(),
    );
  });

  it("validates goal and task request bodies", async () => {
    await signIn();

    const emptyTitle = await postJson("/api/goals", { title: "   ", durationMonths: 1 });
    expect(emptyTitle.status).toBe(400);
    const emptyTitleBody = (await emptyTitle.json()) as {
      error: string;
      issues: string[];
    };
    expect(emptyTitleBody.error).toBe("invalid_request");
    expect(emptyTitleBody.issues.some((issue) => issue.startsWith("title:"))).toBe(true);

    const badDuration = await postJson("/api/goals", { title: "Goal", durationMonths: 7 });
    expect(badDuration.status).toBe(400);
    const badDurationBody = (await badDuration.json()) as {
      error: string;
      issues: string[];
    };
    expect(badDurationBody.error).toBe("invalid_request");
    expect(badDurationBody.issues.some((issue) => issue.startsWith("durationMonths:"))).toBe(
      true,
    );

    const { goal } = await createGoalViaApi();
    const badCadence = await postJson(`/api/goals/${goal.id}/tasks`, {
      title: "Run",
      cadence: "daily",
      targetCount: 3,
    });
    expect(badCadence.status).toBe(400);
    const badCadenceBody = (await badCadence.json()) as {
      error: string;
      issues: string[];
    };
    expect(badCadenceBody.error).toBe("invalid_request");
    expect(badCadenceBody.issues.some((issue) => issue.startsWith("cadence:"))).toBe(true);

    const badTarget = await postJson(`/api/goals/${goal.id}/tasks`, {
      title: "Run",
      cadence: "weekly",
      targetCount: 0,
    });
    expect(badTarget.status).toBe(400);
    const badTargetBody = (await badTarget.json()) as {
      error: string;
      issues: string[];
    };
    expect(badTargetBody.error).toBe("invalid_request");
    expect(badTargetBody.issues.some((issue) => issue.startsWith("targetCount:"))).toBe(true);
  });

  it("supports the full create, track, and undo flow", async () => {
    await signIn();
    const { response: createResponse, goal: created } = await createGoalViaApi({
      title: "Run",
      durationMonths: 1,
    });
    expect(createResponse.status).toBe(201);

    const addTaskResponse = await postJson(`/api/goals/${created.id}/tasks`, {
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    expect(addTaskResponse.status).toBe(201);
    const afterTask = await readGoal(addTaskResponse);
    expect(afterTask.tasks).toHaveLength(1);
    const taskId = afterTask.tasks[0]!.id;
    expect(afterTask.tasks[0]!.progress.periods).toBeDefined();
    expect(afterTask.tasks[0]!.completions).toEqual([]);

    const firstCompletionResponse = await postJson(`/api/tasks/${taskId}/completions`, {
      completedAt: "2000-01-01T00:00:00.000Z",
    });
    expect(firstCompletionResponse.status).toBe(201);
    const afterFirst = await readGoal(firstCompletionResponse);
    expect(afterFirst.tasks[0]!.completions).toHaveLength(1);
    const generatedAt = afterFirst.tasks[0]!.completions![0]!.completedAt;
    expect(Math.abs(Date.now() - Date.parse(generatedAt))).toBeLessThan(60_000);

    const secondCompletionResponse = await app.request(
      `https://app.test/api/tasks/${taskId}/completions`,
      { method: "POST" },
    );
    expect(secondCompletionResponse.status).toBe(201);

    const detailResponse = await app.request(`https://app.test/api/goals/${created.id}`);
    expect(detailResponse.status).toBe(200);
    const detail = await readGoal(detailResponse);
    const task = detail.tasks[0]!;
    expect(task.progress.current).toMatchObject({ done: 2, target: 3 });
    expect(task.progress.attainment).toBeNull();
    expect(task.completions).toHaveLength(2);
    expect(Array.isArray(task.progress.periods)).toBe(true);
    expect(task.progress.periods!.length).toBeGreaterThan(0);

    const completionId = task.completions![0]!.id;
    const deleteResponse = await app.request(
      `https://app.test/api/tasks/${taskId}/completions/${completionId}`,
      { method: "DELETE" },
    );
    expect(deleteResponse.status).toBe(200);
    const afterDelete = await readGoal(deleteResponse);
    const updatedTask = afterDelete.tasks[0]!;
    expect(updatedTask.progress.current?.done).toBe(1);
    expect(updatedTask.completions).toHaveLength(1);
    expect(updatedTask.progress.periods).toBeDefined();
  });

  it("treats foreign goals, tasks, and completions as not found", async () => {
    await signIn();
    const db = getDatabase();
    const now = new Date();
    const otherGoal = await createGoal(db, "user-2", {
      title: "Other goal",
      startDate: now,
      endDate: addMonths(now, 1, APP_TIMEZONE),
    });
    const otherTask = await addTask(db, otherGoal.id, {
      title: "Other task",
      cadence: "weekly",
      targetCount: 2,
    });
    const otherCompletion = await addCompletion(db, otherTask.id, now);

    const listResponse = await app.request("https://app.test/api/goals");
    expect(listResponse.status).toBe(200);
    expect(await listResponse.json()).toEqual({ goals: [] });

    const attempts: Array<[string, () => Response | Promise<Response>]> = [
      ["get goal", () => app.request(`https://app.test/api/goals/${otherGoal.id}`)],
      ["patch goal", () => patchJson(`/api/goals/${otherGoal.id}`, { title: "Hacked" })],
      ["close goal", () => postJson(`/api/goals/${otherGoal.id}/close`, {})],
      [
        "continue goal",
        () => postJson(`/api/goals/${otherGoal.id}/continue`, { durationMonths: 1 }),
      ],
      [
        "add task",
        () =>
          postJson(`/api/goals/${otherGoal.id}/tasks`, {
            title: "Hacked",
            cadence: "weekly",
            targetCount: 1,
          }),
      ],
      ["patch task", () => patchJson(`/api/tasks/${otherTask.id}`, { title: "Hacked" })],
      [
        "delete task",
        () =>
          app.request(`https://app.test/api/tasks/${otherTask.id}`, { method: "DELETE" }),
      ],
      [
        "complete task",
        () =>
          app.request(`https://app.test/api/tasks/${otherTask.id}/completions`, {
            method: "POST",
          }),
      ],
      [
        "delete completion",
        () =>
          app.request(
            `https://app.test/api/tasks/${otherTask.id}/completions/${otherCompletion.id}`,
            { method: "DELETE" },
          ),
      ],
    ];

    for (const [label, attempt] of attempts) {
      const response = await attempt();
      expect(response.status, label).toBe(404);
      expect(await response.json(), label).toEqual({ error: "not_found" });
    }

    expect((await getGoal(db, "user-2", otherGoal.id))?.title).toBe("Other goal");
    expect(await listTasksByGoal(db, otherGoal.id)).toHaveLength(1);
    expect((await listCompletionsByTaskIds(db, [otherTask.id])).length).toBe(1);
  });

  it("closes a goal into a terminal state and blocks further changes", async () => {
    await signIn();
    const { goal: created } = await createGoalViaApi({ title: "Close me", durationMonths: 1 });
    const addTaskResponse = await postJson(`/api/goals/${created.id}/tasks`, {
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    const withTask = await readGoal(addTaskResponse);
    const taskId = withTask.tasks[0]!.id;
    const completionResponse = await postJson(`/api/tasks/${taskId}/completions`, {});
    const withCompletion = await readGoal(completionResponse);
    const completionId = withCompletion.tasks[0]!.completions![0]!.id;

    const beforeClose = Date.now();
    const closeResponse = await postJson(`/api/goals/${created.id}/close`, {});
    expect(closeResponse.status).toBe(200);
    const closed = await readGoal(closeResponse);
    expect(closed.status).toBe("accomplished");
    expect(closed.closedAt).not.toBeNull();
    expect(Date.parse(closed.closedAt!)).toBeGreaterThanOrEqual(beforeClose);
    expect(closed.reviewDue).toBe(false);
    expect(closed.tasks[0]!.progress.periods).toBeDefined();

    const secondClose = await postJson(`/api/goals/${created.id}/close`, {});
    expect(secondClose.status).toBe(409);
    expect(await secondClose.json()).toEqual({ error: "goal_closed" });

    const continueResponse = await postJson(`/api/goals/${created.id}/continue`, {
      durationMonths: 1,
    });
    expect(continueResponse.status).toBe(409);
    expect(await continueResponse.json()).toEqual({ error: "goal_closed" });

    const addTaskResponseAfter = await postJson(`/api/goals/${created.id}/tasks`, {
      title: "Late",
      cadence: "weekly",
      targetCount: 1,
    });
    expect(addTaskResponseAfter.status).toBe(409);
    expect(await addTaskResponseAfter.json()).toEqual({ error: "goal_closed" });

    const patchTaskResponse = await patchJson(`/api/tasks/${taskId}`, { title: "Late" });
    expect(patchTaskResponse.status).toBe(409);
    expect(await patchTaskResponse.json()).toEqual({ error: "goal_closed" });

    const deleteTaskResponse = await app.request(`https://app.test/api/tasks/${taskId}`, {
      method: "DELETE",
    });
    expect(deleteTaskResponse.status).toBe(409);
    expect(await deleteTaskResponse.json()).toEqual({ error: "goal_closed" });

    const completionResponseAfter = await app.request(
      `https://app.test/api/tasks/${taskId}/completions`,
      { method: "POST" },
    );
    expect(completionResponseAfter.status).toBe(409);
    expect(await completionResponseAfter.json()).toEqual({ error: "goal_closed" });

    const deleteCompletionResponse = await app.request(
      `https://app.test/api/tasks/${taskId}/completions/${completionId}`,
      { method: "DELETE" },
    );
    expect(deleteCompletionResponse.status).toBe(409);
    expect(await deleteCompletionResponse.json()).toEqual({ error: "goal_closed" });
  });

  it("flags review when the window ends and continues from now", async () => {
    await signIn();
    const db = getDatabase();
    const now = new Date();
    const endDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const startDate = addMonths(endDate, -1, APP_TIMEZONE);
    const goal = await createGoal(db, "user-1", {
      title: "Due goal",
      startDate,
      endDate,
    });
    const task = await addTask(db, goal.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 2,
    });

    const detailResponse = await app.request(`https://app.test/api/goals/${goal.id}`);
    expect(detailResponse.status).toBe(200);
    const detail = await readGoal(detailResponse);
    expect(detail.reviewDue).toBe(true);

    const blockedCompletion = await app.request(
      `https://app.test/api/tasks/${task.id}/completions`,
      { method: "POST" },
    );
    expect(blockedCompletion.status).toBe(409);
    expect(await blockedCompletion.json()).toEqual({ error: "goal_window_ended" });

    const beforeContinue = new Date();
    const continueResponse = await postJson(`/api/goals/${goal.id}/continue`, {
      durationMonths: 2,
    });
    expect(continueResponse.status).toBe(200);
    const continued = await readGoal(continueResponse);
    const afterContinue = new Date();
    const newEnd = new Date(continued.endDate);
    expect(newEnd.getTime()).toBeGreaterThanOrEqual(
      addMonths(beforeContinue, 2, APP_TIMEZONE).getTime(),
    );
    expect(newEnd.getTime()).toBeLessThanOrEqual(
      addMonths(afterContinue, 2, APP_TIMEZONE).getTime(),
    );
    expect(newEnd.getTime()).toBeGreaterThan(Date.now());
    expect(continued.status).toBe("active");
    expect(continued.reviewDue).toBe(false);

    const allowedCompletion = await app.request(
      `https://app.test/api/tasks/${task.id}/completions`,
      { method: "POST" },
    );
    expect(allowedCompletion.status).toBe(201);
    const afterCompletion = await readGoal(allowedCompletion);
    expect(afterCompletion.tasks[0]!.progress.current?.done).toBe(1);
  });

  it("patches goal details and tasks, and deletes tasks", async () => {
    await signIn();
    const { goal: created } = await createGoalViaApi({
      title: "Original",
      description: "Initial",
      durationMonths: 2,
    });

    const patchGoalResponse = await patchJson(`/api/goals/${created.id}`, {
      title: "Renamed",
      description: null,
    });
    expect(patchGoalResponse.status).toBe(200);
    const patched = await readGoal(patchGoalResponse);
    expect(patched.title).toBe("Renamed");
    expect(patched.description).toBeNull();

    const setDescriptionResponse = await patchJson(`/api/goals/${created.id}`, {
      description: "Fresh",
    });
    expect(setDescriptionResponse.status).toBe(200);
    const withDescription = await readGoal(setDescriptionResponse);
    expect(withDescription.title).toBe("Renamed");
    expect(withDescription.description).toBe("Fresh");

    const addTaskResponse = await postJson(`/api/goals/${created.id}/tasks`, {
      title: "Read",
      cadence: "weekly",
      targetCount: 3,
    });
    expect(addTaskResponse.status).toBe(201);
    const withTask = await readGoal(addTaskResponse);
    const taskId = withTask.tasks[0]!.id;

    const patchTaskResponse = await patchJson(`/api/tasks/${taskId}`, {
      cadence: "monthly",
      targetCount: 4,
    });
    expect(patchTaskResponse.status).toBe(200);
    const patchedTaskGoal = await readGoal(patchTaskResponse);
    expect(patchedTaskGoal.tasks[0]).toMatchObject({
      title: "Read",
      cadence: "monthly",
      targetCount: 4,
    });
    expect(patchedTaskGoal.tasks[0]!.progress.current?.target).toBe(4);

    const deleteTaskResponse = await app.request(`https://app.test/api/tasks/${taskId}`, {
      method: "DELETE",
    });
    expect(deleteTaskResponse.status).toBe(200);
    const afterDelete = await readGoal(deleteTaskResponse);
    expect(afterDelete.tasks).toHaveLength(0);
  });

  it("returns 404 when deleting an unknown or mismatched completion", async () => {
    await signIn();
    const { goal: created } = await createGoalViaApi();
    const firstTaskResponse = await postJson(`/api/goals/${created.id}/tasks`, {
      title: "Run",
      cadence: "weekly",
      targetCount: 2,
    });
    const firstTaskId = (await readGoal(firstTaskResponse)).tasks[0]!.id;
    const secondTaskResponse = await postJson(`/api/goals/${created.id}/tasks`, {
      title: "Swim",
      cadence: "weekly",
      targetCount: 2,
    });
    const secondTaskId = (await readGoal(secondTaskResponse)).tasks[1]!.id;
    const completionResponse = await postJson(`/api/tasks/${firstTaskId}/completions`, {});
    const completionId = (await readGoal(completionResponse)).tasks[0]!.completions![0]!.id;

    const unknownResponse = await app.request(
      `https://app.test/api/tasks/${firstTaskId}/completions/unknown-id`,
      { method: "DELETE" },
    );
    expect(unknownResponse.status).toBe(404);
    expect(await unknownResponse.json()).toEqual({ error: "not_found" });

    const mismatchedResponse = await app.request(
      `https://app.test/api/tasks/${secondTaskId}/completions/${completionId}`,
      { method: "DELETE" },
    );
    expect(mismatchedResponse.status).toBe(404);
    expect(await mismatchedResponse.json()).toEqual({ error: "not_found" });

    const detailResponse = await app.request(`https://app.test/api/goals/${created.id}`);
    const detail = await readGoal(detailResponse);
    expect(detail.tasks[0]!.completions).toHaveLength(1);
  });

  it("lists summaries without detail fields and orders active then accomplished", async () => {
    await signIn();
    const db = getDatabase();
    const now = new Date();
    const activeLate = await createGoal(db, "user-1", {
      title: "Active late",
      startDate: now,
      endDate: addMonths(now, 3, APP_TIMEZONE),
    });
    const activeSoon = await createGoal(db, "user-1", {
      title: "Active soon",
      startDate: now,
      endDate: addMonths(now, 1, APP_TIMEZONE),
    });
    const doneOlder = await createGoal(db, "user-1", {
      title: "Done older",
      startDate: now,
      endDate: addMonths(now, 1, APP_TIMEZONE),
    });
    const doneNewer = await createGoal(db, "user-1", {
      title: "Done newer",
      startDate: now,
      endDate: addMonths(now, 1, APP_TIMEZONE),
    });
    await closeGoal(db, doneOlder.id, new Date(now.getTime() - 2000));
    await closeGoal(db, doneNewer.id, new Date(now.getTime() - 1000));
    const task = await addTask(db, activeSoon.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 2,
    });
    await addCompletion(db, task.id, now);

    const response = await app.request("https://app.test/api/goals");
    expect(response.status).toBe(200);
    const { goals } = (await response.json()) as { goals: GoalView[] };
    expect(goals.map((goal) => goal.id)).toEqual([
      activeSoon.id,
      activeLate.id,
      doneNewer.id,
      doneOlder.id,
    ]);

    const summaryTask = goals[0]!.tasks[0]!;
    expect("periods" in summaryTask.progress).toBe(false);
    expect("completions" in summaryTask).toBe(false);
    expect(summaryTask.progress.totalDone).toBe(1);
    expect(summaryTask.progress.current?.done).toBe(1);
    expect(summaryTask.lastCompletion?.id).toBeTruthy();
    expect(summaryTask.lastCompletion?.completedAt).toBeTruthy();
  });

  it("exposes the most recent in-window completion on summaries and detail views", async () => {
    await signIn();
    const db = getDatabase();
    const now = new Date();
    const startDate = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
    const endDate = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const goal = await createGoal(db, "user-1", { title: "Windowed", startDate, endDate });
    const task = await addTask(db, goal.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 2,
    });

    const beforeWindow = await addCompletion(
      db,
      task.id,
      new Date(startDate.getTime() - 60_000),
    );
    const earlier = await addCompletion(
      db,
      task.id,
      new Date(now.getTime() - 2 * 60 * 60 * 1000),
    );
    const latest = await addCompletion(db, task.id, new Date(now.getTime() - 60 * 60 * 1000));
    await addCompletion(db, task.id, new Date(endDate.getTime() + 60_000));

    const listResponse = await app.request("https://app.test/api/goals");
    const { goals } = (await listResponse.json()) as { goals: GoalView[] };
    const summaryTask = goals[0]!.tasks[0]!;
    expect(summaryTask.lastCompletion).toEqual({
      id: latest.id,
      completedAt: latest.completedAt.toISOString(),
    });

    const detailResponse = await app.request(`https://app.test/api/goals/${goal.id}`);
    const detail = await readGoal(detailResponse);
    const detailTask = detail.tasks[0]!;
    expect(detailTask.lastCompletion).toEqual(summaryTask.lastCompletion);
    expect(detailTask.completions).toHaveLength(4);
    expect(detailTask.completions![0]!.id).toBe(beforeWindow.id);

    await app.request(`https://app.test/api/tasks/${task.id}/completions/${latest.id}`, {
      method: "DELETE",
    });
    const afterUndo = await readGoal(
      await app.request(`https://app.test/api/goals/${goal.id}`),
    );
    expect(afterUndo.tasks[0]!.lastCompletion).toEqual({
      id: earlier.id,
      completedAt: earlier.completedAt.toISOString(),
    });
  });

  it("returns a null lastCompletion for tasks without in-window completions", async () => {
    await signIn();
    const { goal } = await createGoalViaApi({ title: "Empty", durationMonths: 1 });
    const addTaskResponse = await postJson(`/api/goals/${goal.id}/tasks`, {
      title: "Run",
      cadence: "weekly",
      targetCount: 2,
    });
    const withTask = await readGoal(addTaskResponse);
    expect(withTask.tasks[0]!.lastCompletion).toBeNull();
  });
});
