import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { createDatabase, type Database } from "./client";
import { goals, taskCompletions, tasks, users } from "./schema";
import {
  addCompletion,
  addTask,
  closeGoal,
  createGoal,
  deleteCompletion,
  deleteTask,
  extendGoal,
  getGoal,
  getUserTask,
  listCompletionsByTaskIds,
  listGoals,
  listTasksByGoal,
  updateGoalDetails,
  updateTask,
} from "./goals";

const startDate = new Date("2026-12-29T10:00:00Z");
const endDate = new Date("2027-01-29T10:00:00Z");

async function seedGoal(db: Database, userId = "user-1") {
  return createGoal(db, userId, {
    title: "Get fitter",
    description: "Build a base",
    startDate,
    endDate,
  });
}

describe("goal repositories", () => {
  beforeEach(async () => {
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

  it("creates an active goal with defaults and scopes reads by user", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    const withoutDescription = await createGoal(db, "user-1", {
      title: "Read more",
      startDate,
      endDate,
    });

    expect(goal.id).toBeTruthy();
    expect(goal).toMatchObject({
      userId: "user-1",
      title: "Get fitter",
      description: "Build a base",
      status: "active",
      closedAt: null,
    });
    expect(goal.startDate).toBeInstanceOf(Date);
    expect(goal.startDate.getTime()).toBe(startDate.getTime());
    expect(goal.endDate.getTime()).toBe(endDate.getTime());
    expect(goal.createdAt).toBeInstanceOf(Date);
    expect(goal.updatedAt).toBeInstanceOf(Date);
    expect(withoutDescription.description).toBeNull();

    await seedGoal(db, "user-2");
    const userOneGoals = await listGoals(db, "user-1");
    expect(userOneGoals).toHaveLength(2);
    expect(userOneGoals.every((row) => row.userId === "user-1")).toBe(true);
    expect(await listGoals(db, "user-2")).toHaveLength(1);

    expect((await getGoal(db, "user-1", goal.id))?.id).toBe(goal.id);
    expect(await getGoal(db, "user-2", goal.id)).toBeUndefined();
    expect(await getGoal(db, "user-1", "missing")).toBeUndefined();
  });

  it("updates goal details and can clear the description", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    await db.update(goals).set({ updatedAt: new Date(0) }).where(eq(goals.id, goal.id));

    const updated = await updateGoalDetails(db, goal.id, {
      title: "Run a marathon",
      description: "Follow the plan",
    });

    expect(updated).toMatchObject({
      id: goal.id,
      title: "Run a marathon",
      description: "Follow the plan",
    });
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(0);

    const cleared = await updateGoalDetails(db, goal.id, { description: null });
    expect(cleared).toMatchObject({ title: "Run a marathon", description: null });
    expect(await updateGoalDetails(db, "missing", { title: "Nope" })).toBeUndefined();
  });

  it("closes and extends goals while updating timestamps", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    await db.update(goals).set({ updatedAt: new Date(0) }).where(eq(goals.id, goal.id));
    const closedAt = new Date("2027-01-10T10:00:00Z");

    const closed = await closeGoal(db, goal.id, closedAt);

    expect(closed).toMatchObject({ id: goal.id, status: "accomplished" });
    expect(closed!.closedAt?.toISOString()).toBe(closedAt.toISOString());
    expect(closed!.updatedAt.getTime()).toBeGreaterThan(0);

    const newEnd = new Date("2027-02-28T10:00:00Z");
    await db.update(goals).set({ updatedAt: new Date(0) }).where(eq(goals.id, goal.id));
    const extended = await extendGoal(db, goal.id, newEnd);

    expect(extended!.endDate.toISOString()).toBe(newEnd.toISOString());
    expect(extended!.updatedAt.getTime()).toBeGreaterThan(0);
    expect(await closeGoal(db, "missing", closedAt)).toBeUndefined();
    expect(await extendGoal(db, "missing", newEnd)).toBeUndefined();
  });

  it("manages tasks with ordering, partial updates, and user scoping", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    const first = await addTask(db, goal.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    const second = await addTask(db, goal.id, {
      title: "Swim",
      cadence: "monthly",
      targetCount: 5,
    });
    await db
      .update(tasks)
      .set({ createdAt: new Date("2027-01-01T00:00:00Z") })
      .where(eq(tasks.id, second.id));
    await db
      .update(tasks)
      .set({ createdAt: new Date("2026-12-01T00:00:00Z") })
      .where(eq(tasks.id, first.id));

    expect(first).toMatchObject({
      goalId: goal.id,
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    expect((await listTasksByGoal(db, goal.id)).map((task) => task.id)).toEqual([
      first.id,
      second.id,
    ]);

    const found = await getUserTask(db, "user-1", first.id);
    expect(found?.task.id).toBe(first.id);
    expect(found?.goal.id).toBe(goal.id);
    expect(await getUserTask(db, "user-2", first.id)).toBeUndefined();
    expect(await getUserTask(db, "user-1", "missing")).toBeUndefined();

    await db.update(tasks).set({ updatedAt: new Date(0) }).where(eq(tasks.id, first.id));
    const renamed = await updateTask(db, first.id, { title: "Run far" });
    expect(renamed).toMatchObject({
      title: "Run far",
      cadence: "weekly",
      targetCount: 3,
    });
    expect(renamed!.updatedAt.getTime()).toBeGreaterThan(0);

    const retargeted = await updateTask(db, first.id, {
      cadence: "monthly",
      targetCount: 7,
    });
    expect(retargeted).toMatchObject({
      title: "Run far",
      cadence: "monthly",
      targetCount: 7,
    });
    expect(await updateTask(db, "missing", { title: "Nope" })).toBeUndefined();
  });

  it("deletes tasks and their completions while reporting unknown ids", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    const task = await addTask(db, goal.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    await addCompletion(db, task.id, new Date("2026-12-30T10:00:00Z"));

    expect(await deleteTask(db, "missing")).toBe(false);
    expect(await deleteTask(db, task.id)).toBe(true);
    expect(await deleteTask(db, task.id)).toBe(false);
    expect(await db.select().from(tasks)).toHaveLength(0);
    expect(await db.select().from(taskCompletions)).toHaveLength(0);
  });

  it("cascades user deletion through goals, tasks, and completions", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    const task = await addTask(db, goal.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    await addCompletion(db, task.id, new Date("2026-12-30T10:00:00Z"));

    await db.delete(users).where(eq(users.id, "user-1"));

    expect(await db.select().from(goals)).toHaveLength(0);
    expect(await db.select().from(tasks)).toHaveLength(0);
    expect(await db.select().from(taskCompletions)).toHaveLength(0);
  });

  it("logs, lists, and deletes completions scoped to their task", async () => {
    const db = createDatabase(env.DB);
    const goal = await seedGoal(db);
    const taskA = await addTask(db, goal.id, {
      title: "Run",
      cadence: "weekly",
      targetCount: 3,
    });
    const taskB = await addTask(db, goal.id, {
      title: "Swim",
      cadence: "weekly",
      targetCount: 2,
    });
    const first = await addCompletion(db, taskA.id, new Date("2027-01-02T10:00:00Z"));
    const earliest = await addCompletion(db, taskB.id, new Date("2027-01-01T10:00:00Z"));
    const latest = await addCompletion(db, taskA.id, new Date("2027-01-03T10:00:00Z"));

    expect(first).toMatchObject({ taskId: taskA.id });
    expect(first.completedAt).toBeInstanceOf(Date);
    expect(first.completedAt.toISOString()).toBe("2027-01-02T10:00:00.000Z");
    expect(first.createdAt).toBeInstanceOf(Date);

    expect(
      (await listCompletionsByTaskIds(db, [taskA.id, taskB.id])).map((row) => row.id),
    ).toEqual([earliest.id, first.id, latest.id]);
    expect(await listCompletionsByTaskIds(db, [])).toEqual([]);
    expect(await listCompletionsByTaskIds(db, ["missing"])).toEqual([]);

    expect(await deleteCompletion(db, taskB.id, first.id)).toBe(false);
    expect(await deleteCompletion(db, taskA.id, first.id)).toBe(true);
    expect(await deleteCompletion(db, taskA.id, first.id)).toBe(false);
    expect((await listCompletionsByTaskIds(db, [taskA.id])).map((row) => row.id)).toEqual([
      latest.id,
    ]);
  });
});
