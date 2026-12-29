import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "./client";
import {
  goals,
  taskCompletions,
  tasks,
  type Cadence,
  type GoalRow,
  type TaskCompletionRow,
  type TaskRow,
} from "./schema";

export interface CreateGoalInput {
  title: string;
  description?: string | null;
  startDate: Date;
  endDate: Date;
}

export interface UpdateGoalDetailsInput {
  title?: string;
  description?: string | null;
}

export interface CreateTaskInput {
  title: string;
  cadence: Cadence;
  targetCount: number;
}

export interface UpdateTaskInput {
  title?: string;
  cadence?: Cadence;
  targetCount?: number;
}

export async function createGoal(
  db: Database,
  userId: string,
  input: CreateGoalInput,
): Promise<GoalRow> {
  const [row] = await db
    .insert(goals)
    .values({
      id: crypto.randomUUID(),
      userId,
      title: input.title,
      description: input.description ?? null,
      startDate: input.startDate,
      endDate: input.endDate,
      status: "active",
      closedAt: null,
    })
    .returning();
  if (!row) {
    throw new Error("goal_not_created");
  }
  return row;
}

export async function listGoals(db: Database, userId: string): Promise<GoalRow[]> {
  return db.select().from(goals).where(eq(goals.userId, userId)).all();
}

export async function getGoal(
  db: Database,
  userId: string,
  goalId: string,
): Promise<GoalRow | undefined> {
  return db
    .select()
    .from(goals)
    .where(and(eq(goals.id, goalId), eq(goals.userId, userId)))
    .get();
}

export async function updateGoalDetails(
  db: Database,
  goalId: string,
  input: UpdateGoalDetailsInput,
): Promise<GoalRow | undefined> {
  const patch: Partial<typeof goals.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    patch.title = input.title;
  }
  if (input.description !== undefined) {
    patch.description = input.description;
  }
  const [row] = await db
    .update(goals)
    .set(patch)
    .where(eq(goals.id, goalId))
    .returning();
  return row;
}

export async function closeGoal(
  db: Database,
  goalId: string,
  closedAt: Date,
): Promise<GoalRow | undefined> {
  const [row] = await db
    .update(goals)
    .set({ status: "accomplished", closedAt, updatedAt: new Date() })
    .where(eq(goals.id, goalId))
    .returning();
  return row;
}

export async function extendGoal(
  db: Database,
  goalId: string,
  endDate: Date,
): Promise<GoalRow | undefined> {
  const [row] = await db
    .update(goals)
    .set({ endDate, updatedAt: new Date() })
    .where(eq(goals.id, goalId))
    .returning();
  return row;
}

export async function listTasksByGoal(db: Database, goalId: string): Promise<TaskRow[]> {
  return db
    .select()
    .from(tasks)
    .where(eq(tasks.goalId, goalId))
    .orderBy(asc(tasks.createdAt))
    .all();
}

export async function addTask(
  db: Database,
  goalId: string,
  input: CreateTaskInput,
): Promise<TaskRow> {
  const [row] = await db
    .insert(tasks)
    .values({
      id: crypto.randomUUID(),
      goalId,
      title: input.title,
      cadence: input.cadence,
      targetCount: input.targetCount,
    })
    .returning();
  if (!row) {
    throw new Error("task_not_created");
  }
  return row;
}

export async function getUserTask(
  db: Database,
  userId: string,
  taskId: string,
): Promise<{ task: TaskRow; goal: GoalRow } | undefined> {
  return db
    .select({ task: tasks, goal: goals })
    .from(tasks)
    .innerJoin(goals, eq(tasks.goalId, goals.id))
    .where(and(eq(tasks.id, taskId), eq(goals.userId, userId)))
    .get();
}

export async function updateTask(
  db: Database,
  taskId: string,
  input: UpdateTaskInput,
): Promise<TaskRow | undefined> {
  const patch: Partial<typeof tasks.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    patch.title = input.title;
  }
  if (input.cadence !== undefined) {
    patch.cadence = input.cadence;
  }
  if (input.targetCount !== undefined) {
    patch.targetCount = input.targetCount;
  }
  const [row] = await db
    .update(tasks)
    .set(patch)
    .where(eq(tasks.id, taskId))
    .returning();
  return row;
}

export async function deleteTask(db: Database, taskId: string): Promise<boolean> {
  const rows = await db
    .delete(tasks)
    .where(eq(tasks.id, taskId))
    .returning({ id: tasks.id });
  return rows.length > 0;
}

export async function addCompletion(
  db: Database,
  taskId: string,
  completedAt: Date,
): Promise<TaskCompletionRow> {
  const [row] = await db
    .insert(taskCompletions)
    .values({
      id: crypto.randomUUID(),
      taskId,
      completedAt,
    })
    .returning();
  if (!row) {
    throw new Error("completion_not_created");
  }
  return row;
}

export async function deleteCompletion(
  db: Database,
  taskId: string,
  completionId: string,
): Promise<boolean> {
  const rows = await db
    .delete(taskCompletions)
    .where(and(eq(taskCompletions.id, completionId), eq(taskCompletions.taskId, taskId)))
    .returning({ id: taskCompletions.id });
  return rows.length > 0;
}

export async function listCompletionsByTaskIds(
  db: Database,
  taskIds: string[],
): Promise<TaskCompletionRow[]> {
  if (taskIds.length === 0) {
    return [];
  }
  return db
    .select()
    .from(taskCompletions)
    .where(inArray(taskCompletions.taskId, taskIds))
    .orderBy(asc(taskCompletions.completedAt))
    .all();
}
