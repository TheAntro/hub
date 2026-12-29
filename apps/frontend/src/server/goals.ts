import { Hono, type Context } from "hono";
import { z } from "astro/zod";
import type { AuthEnv } from "@/lib/auth/user";
import { getDatabase } from "@/lib/db/client";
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
  updateGoalDetails,
  updateTask,
} from "@/lib/db/goals";
import { getGoalView, listGoalViews } from "@/lib/goals/service";
import { APP_TIMEZONE, addMonths } from "@/lib/goals/time";
import { requireUserApi } from "@/server/auth";
import { jsonBody } from "@/server/validation";

const titleSchema = z.string().trim().min(1).max(200);
const descriptionSchema = z.string().trim().max(2000);
const durationMonthsSchema = z.number().int().min(1).max(6);
const cadenceSchema = z.enum(["weekly", "monthly"]);
const targetCountSchema = z.number().int().min(1).max(7);

const createGoalSchema = z.object({
  title: titleSchema,
  description: descriptionSchema.nullable().optional(),
  durationMonths: durationMonthsSchema,
});

const patchGoalSchema = z.object({
  title: titleSchema.optional(),
  description: descriptionSchema.nullable().optional(),
});

const continueGoalSchema = z.object({
  durationMonths: durationMonthsSchema,
});

const taskSchema = z.object({
  title: titleSchema,
  cadence: cadenceSchema,
  targetCount: targetCountSchema,
});

const createTaskSchema = taskSchema.refine(
  (data) => data.targetCount <= (data.cadence === "weekly" ? 7 : 4),
  { message: "targetCount must be at most 4 for monthly cadence", path: ["targetCount"] },
);

const taskPatchSchema = taskSchema.partial();

function currentUserId(c: Context<AuthEnv>): string {
  return c.var.user!.id;
}

const app = new Hono<AuthEnv>();

export const goalRoutes = app
  .use("/goals", requireUserApi)
  .use("/goals/*", requireUserApi)
  .use("/tasks/*", requireUserApi)
  .get("/goals", async (c) => {
    const goals = await listGoalViews(getDatabase(), currentUserId(c));
    return c.json({ goals });
  })
  .post("/goals", jsonBody(createGoalSchema), async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const body = c.req.valid("json");
    const startDate = new Date();
    const endDate = addMonths(startDate, body.durationMonths, APP_TIMEZONE);
    const created = await createGoal(db, userId, {
      title: body.title,
      description: body.description ?? null,
      startDate,
      endDate,
    });
    const goal = await getGoalView(db, userId, created.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal }, 201);
  })
  .get("/goals/:id", async (c) => {
    const goal = await getGoalView(getDatabase(), currentUserId(c), c.req.param("id"));
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  })
  .patch("/goals/:id", jsonBody(patchGoalSchema), async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const goalId = c.req.param("id");
    const existing = await getGoal(db, userId, goalId);
    if (!existing) {
      return c.json({ error: "not_found" }, 404);
    }
    await updateGoalDetails(db, existing.id, c.req.valid("json"));
    const goal = await getGoalView(db, userId, existing.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  })
  .post("/goals/:id/close", async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const existing = await getGoal(db, userId, c.req.param("id"));
    if (!existing) {
      return c.json({ error: "not_found" }, 404);
    }
    if (existing.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    await closeGoal(db, existing.id, new Date());
    const goal = await getGoalView(db, userId, existing.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  })
  .post("/goals/:id/continue", jsonBody(continueGoalSchema), async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const existing = await getGoal(db, userId, c.req.param("id"));
    if (!existing) {
      return c.json({ error: "not_found" }, 404);
    }
    if (existing.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    const now = new Date();
    const base =
      now.getTime() >= existing.endDate.getTime() ? now : existing.endDate;
    const endDate = addMonths(
      base,
      c.req.valid("json").durationMonths,
      APP_TIMEZONE,
    );
    await extendGoal(db, existing.id, endDate);
    const goal = await getGoalView(db, userId, existing.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  })
  .post("/goals/:goalId/tasks", jsonBody(createTaskSchema), async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const existing = await getGoal(db, userId, c.req.param("goalId"));
    if (!existing) {
      return c.json({ error: "not_found" }, 404);
    }
    if (existing.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    await addTask(db, existing.id, c.req.valid("json"));
    const goal = await getGoalView(db, userId, existing.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal }, 201);
  })
  .patch("/tasks/:id", jsonBody(taskPatchSchema), async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const found = await getUserTask(db, userId, c.req.param("id"));
    if (!found) {
      return c.json({ error: "not_found" }, 404);
    }
    if (found.goal.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    const patch = c.req.valid("json");
    if (patch.targetCount !== undefined) {
      const effectiveCadence = patch.cadence ?? found.task.cadence;
      const max = effectiveCadence === "weekly" ? 7 : 4;
      if (patch.targetCount > max) {
        return c.json(
          { error: "invalid_request", issues: [`targetCount: Number must be less than or equal to ${max}`] },
          400,
        );
      }
    }
    const updated = await updateTask(db, found.task.id, patch);
    if (!updated) {
      return c.json({ error: "not_found" }, 404);
    }
    const goal = await getGoalView(db, userId, found.goal.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  })
  .delete("/tasks/:id", async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const found = await getUserTask(db, userId, c.req.param("id"));
    if (!found) {
      return c.json({ error: "not_found" }, 404);
    }
    if (found.goal.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    await deleteTask(db, found.task.id);
    const goal = await getGoalView(db, userId, found.goal.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  })
  .post("/tasks/:id/completions", async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const found = await getUserTask(db, userId, c.req.param("id"));
    if (!found) {
      return c.json({ error: "not_found" }, 404);
    }
    if (found.goal.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    const now = new Date();
    if (now.getTime() >= found.goal.endDate.getTime()) {
      return c.json({ error: "goal_window_ended" }, 409);
    }
    await addCompletion(db, found.task.id, now);
    const goal = await getGoalView(db, userId, found.goal.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal }, 201);
  })
  .delete("/tasks/:id/completions/:completionId", async (c) => {
    const db = getDatabase();
    const userId = currentUserId(c);
    const found = await getUserTask(db, userId, c.req.param("id"));
    if (!found) {
      return c.json({ error: "not_found" }, 404);
    }
    if (found.goal.status !== "active") {
      return c.json({ error: "goal_closed" }, 409);
    }
    if (Date.now() >= found.goal.endDate.getTime()) {
      return c.json({ error: "goal_window_ended" }, 409);
    }
    const deleted = await deleteCompletion(
      db,
      found.task.id,
      c.req.param("completionId"),
    );
    if (!deleted) {
      return c.json({ error: "not_found" }, 404);
    }
    const goal = await getGoalView(db, userId, found.goal.id);
    if (!goal) {
      return c.json({ error: "not_found" }, 404);
    }
    return c.json({ goal });
  });
