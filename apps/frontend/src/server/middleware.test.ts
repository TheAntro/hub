import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { FakeSession } from "@/test/fake-session";
import { writeAuth } from "@/lib/auth/session";
import type { AuthEnv, AuthRecord, AuthUser } from "@/lib/auth/user";
import { requireUserPage, withUser } from "./auth";

const testState = vi.hoisted(() => ({
  session: undefined as unknown,
}));

vi.mock("@/lib/auth/bridge", () => ({
  getSession: () => testState.session,
  setSharedLocalsUser: () => {},
  attachSessionCookies: async (_c: unknown, next: () => Promise<void>) => {
    await next();
  },
}));

vi.mock("@/lib/auth/config", () => ({
  getAuthConfig: () => {
    throw new Error("auth config is not used in middleware tests");
  },
}));

vi.mock("@/lib/db/client", () => ({
  getDatabase: () => {
    throw new Error("database is not used in middleware tests");
  },
}));

const user: AuthUser = {
  id: "user-1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  emailVerified: true,
  picture: null,
  username: "ada",
};

const record: AuthRecord = {
  user,
  idToken: "id-token",
};

describe("auth middleware", () => {
  let session: FakeSession;

  beforeEach(() => {
    session = new FakeSession();
    testState.session = session;
  });

  it("requireUserPage redirects anonymous requests with the sanitized path", async () => {
    const app = new Hono<AuthEnv>();
    app.use(withUser);
    app.use("/app/*", requireUserPage);
    app.get("/app/settings", (c) => c.text("protected"));

    const response = await app.request("https://app.test/app/settings?tab=1");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `/api/auth/login?returnTo=${encodeURIComponent("/app/settings?tab=1")}`,
    );
  });

  it("requireUserPage rejects unsafe redirect paths", async () => {
    const app = new Hono<AuthEnv>();
    app.use(withUser);
    app.use("/*", requireUserPage);

    const response = await app.request("https://app.test/%2F%2Fevil.example/app");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `/api/auth/login?returnTo=${encodeURIComponent("/app")}`,
    );
  });

  it("requireUserPage lets signed-in requests through", async () => {
    await writeAuth(session, record);
    const app = new Hono<AuthEnv>();
    app.use(withUser);
    app.use("/app/*", requireUserPage);
    app.get("/app/settings", (c) => c.text("protected"));

    const response = await app.request("https://app.test/app/settings");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("protected");
  });
});
