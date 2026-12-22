import { Hono } from "hono";

const app = new Hono({ strict: false });

const routes = app.get("/", (c) => {
  return c.json({ data: "Hello from Hono!" });
});

export { app };
export type AppType = typeof routes;
export default app;
