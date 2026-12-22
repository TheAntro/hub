import { Hono } from "hono";
import { astro } from "astro/hono";
import { app } from "@/server";

const fetchApp = new Hono();

fetchApp.route("/api", app);
fetchApp.use(astro());

export default fetchApp;
