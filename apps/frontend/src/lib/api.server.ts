import { hc } from "hono/client";
import { app, type AppType } from "@/server";

export const serverClient = hc<AppType>("http://localhost", { fetch: app.request });
