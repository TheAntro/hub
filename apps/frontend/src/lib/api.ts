import { hc } from "hono/client";
import type { AppType } from "@/server";

export const client = hc<AppType>("/api", {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await fetch(input, init);
    if (response.status === 401 && typeof window !== "undefined") {
      window.location.href = "/api/auth/login?returnTo=%2Fapp";
    }
    return response;
  },
});
