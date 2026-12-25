import { Hono } from "hono";
import { authRoutes, requireUserApi } from "@/server/auth";
import type { AuthEnv } from "@/lib/auth/user";

const app = new Hono<AuthEnv>({ strict: false });

const routes = app
  .get("/", (c) => c.json({ data: "Hello from Hono!" }))
  .route("/auth", authRoutes)
  .get("/me", requireUserApi, (c) => c.json({ user: c.var.user }));

export { app };
export type AppType = typeof routes;
export default app;
