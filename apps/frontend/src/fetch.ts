import { Hono } from "hono";
import { astro, sessions } from "astro/hono";
import { attachSessionCookies } from "@/lib/auth/bridge";
import { requireUserPage, withUser } from "@/server/auth";
import type { AuthEnv } from "@/lib/auth/user";
import { app as apiApp } from "@/server";

const app = new Hono<AuthEnv>();

app.use(attachSessionCookies);
app.use(sessions());
app.use(withUser);
app.use("/app/*", requireUserPage);
app.route("/api", apiApp);
app.use(astro());

export default app;
