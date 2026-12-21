import { Hono } from "hono";
import { cors } from "hono/cors";

const app = new Hono({ strict: false }).basePath("/api");

app.use(
  "*",
  cors({
    origin: "*",
  }),
);

const routes = app.get("/", (c) => {
  return c.json({ data: "Hello from Hono!" });
});

export { app };
export type AppType = typeof routes;
export default app;
