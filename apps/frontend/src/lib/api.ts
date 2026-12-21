import { hc } from "hono/client";
import type { AppType } from "@/server";

const BASE_URL = "/api";

export const client = hc<AppType>(BASE_URL);
