import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { app as apiApp } from "@/server";
import { withUser } from "./auth";
import { FakeSession } from "@/test/fake-session";
import { createOidcFixture, type OidcFixture } from "@/test/oidc-fixture";
import { env } from "cloudflare:workers";
import { AUTH_KEY, PENDING_LOGIN_KEY, readAuth, writeAuth } from "@/lib/auth/session";
import type { AuthEnv, AuthRecord } from "@/lib/auth/user";
import { getDatabase } from "@/lib/db/client";

const testState = vi.hoisted(() => ({
  session: undefined as unknown,
  config: undefined as unknown,
  setSharedLocalsUser: vi.fn(),
}));

vi.mock("@/lib/auth/bridge", () => ({
  getSession: () => testState.session,
  setSharedLocalsUser: (_c: unknown, user: unknown) => testState.setSharedLocalsUser(user),
  attachSessionCookies: async (_c: unknown, next: () => Promise<void>) => {
    await next();
  },
}));

vi.mock("@/lib/auth/config", () => ({
  getAuthConfig: () => testState.config,
}));

function makeRecord(): AuthRecord {
  return {
    user: {
      id: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: null,
      username: "ada",
    },
    idToken: "id-token",
  };
}

describe("auth routes", () => {
  let fixture: OidcFixture;
  let app: Hono<AuthEnv>;
  let session: FakeSession;

  beforeAll(async () => {
    fixture = await createOidcFixture();
    vi.stubGlobal("fetch", fixture.fetch);
    app = new Hono<AuthEnv>();
    app.use(withUser);
    app.route("/api", apiApp);
  });

  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fixture.reset();
    session = new FakeSession();
    testState.session = session;
    testState.config = fixture.config;
    testState.setSharedLocalsUser.mockReset();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_identities"),
      env.DB.prepare("DELETE FROM users"),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function startPending(returnTo = "/app/settings") {
    const response = await app.request(
      `https://app.test/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`,
    );
    const pending = await session.get(PENDING_LOGIN_KEY);
    return { response, pending: pending as { state: string; nonce: string; codeVerifier: string; returnTo: string } };
  }

  it("stores pending login and redirects to the authorization endpoint", async () => {
    const response = await app.request(
      "https://app.test/api/auth/login?returnTo=%2Fapp%2Fsettings",
    );
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location")!);
    expect(`${location.origin}${location.pathname}`).toBe(
      "https://auth.test/oidc/auth",
    );
    expect(location.searchParams.get("client_id")).toBe(fixture.clientId);
    expect(location.searchParams.get("redirect_uri")).toBe(
      "https://app.test/api/auth/callback",
    );
    expect(location.searchParams.get("scope")).toBe("openid profile email");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");

    const pending = (await session.get(PENDING_LOGIN_KEY)) as {
      state: string;
      nonce: string;
      codeVerifier: string;
      returnTo: string;
    };
    expect(pending).toMatchObject({
      state: location.searchParams.get("state"),
      nonce: location.searchParams.get("nonce"),
      returnTo: "/app/settings",
    });
    expect(pending.codeVerifier).toBeTruthy();
    expect(session.regenerations).toBe(0);
    expect(testState.setSharedLocalsUser).toHaveBeenCalledWith(null);
  });

  it("sanitizes returnTo before storing it", async () => {
    const { pending } = await startPending("https://evil.example/phish");
    expect(pending.returnTo).toBe("/app");
  });

  it("redirects an already signed-in user to the return target", async () => {
    await writeAuth(session, makeRecord());
    const response = await app.request(
      "https://app.test/api/auth/login?returnTo=%2Fapp%2Fsettings",
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/app/settings");
    expect(session.has(PENDING_LOGIN_KEY)).toBe(false);
  });

  it("establishes a session on a successful callback", async () => {
    const { pending } = await startPending("/app/settings");
    fixture.nonce = pending.nonce;
    const response = await app.request(
      `https://app.test/api/auth/callback?code=auth-code&state=${encodeURIComponent(pending.state)}`,
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/app/settings");
    expect(session.regenerations).toBe(1);
    expect(session.has(PENDING_LOGIN_KEY)).toBe(false);

    const auth = await readAuth(session);
    expect(auth?.user).toMatchObject({
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: "https://example.com/ada.png",
      username: "ada",
    });
    expect(auth?.user.id).toBeTruthy();
    expect(auth?.user.id).not.toBe("user-1");
    expect(auth?.idToken.split(".")).toHaveLength(3);

    const { users, userIdentities } = await import("@/lib/db/schema");
    const db = getDatabase();
    const storedUsers = await db.select().from(users);
    expect(storedUsers).toHaveLength(1);
    expect(Object.keys(storedUsers[0]!).sort()).toEqual(["createdAt", "id", "updatedAt"]);
    expect(await db.select().from(userIdentities)).toEqual([
      expect.objectContaining({
        userId: auth!.user.id,
        issuer: fixture.config.issuer.href,
        subject: "user-1",
      }),
    ]);
    expect(fixture.calls.token).toHaveLength(1);
    expect(fixture.calls.token[0]!.get("code_verifier")).toBe(pending.codeVerifier);
  });

  it("redirects to login when the callback has no pending login", async () => {
    const response = await app.request(
      "https://app.test/api/auth/callback?code=auth-code&state=state",
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/api/auth/login?error=expired");
    expect(session.has(AUTH_KEY)).toBe(false);
    expect(session.regenerations).toBe(0);
  });

  it("rejects a callback with a wrong state without establishing a session", async () => {
    await startPending();
    const response = await app.request(
      "https://app.test/api/auth/callback?code=auth-code&state=wrong-state",
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/api/auth/login?error=failed");
    expect(session.has(AUTH_KEY)).toBe(false);
    expect(session.regenerations).toBe(0);
    expect(session.has(PENDING_LOGIN_KEY)).toBe(false);
  });

  it("rejects a failed token exchange with a generic error", async () => {
    const { pending } = await startPending();
    fixture.nonce = pending.nonce;
    fixture.tokenError = new Response(
      JSON.stringify({ error: "invalid_grant", error_description: "do-not-leak" }),
      { status: 400, headers: { "content-type": "application/json" } },
    );
    const response = await app.request(
      `https://app.test/api/auth/callback?code=auth-code&state=${encodeURIComponent(pending.state)}`,
    );
    expect(response.status).toBe(302);
    const location = response.headers.get("location");
    expect(location).toBe("/api/auth/login?error=failed");
    expect(location).not.toContain("do-not-leak");
    expect(location).not.toContain("invalid_grant");
    expect(session.has(AUTH_KEY)).toBe(false);
    expect(session.regenerations).toBe(0);
  });

  it("destroys the session and ends the Logto session on logout", async () => {
    await writeAuth(session, makeRecord());
    const response = await app.request("https://app.test/api/auth/logout", {
      method: "POST",
    });
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location")!);
    expect(location.origin + location.pathname).toBe("https://auth.test/oidc/session/end");
    expect(location.searchParams.get("id_token_hint")).toBe("id-token");
    expect(location.searchParams.get("post_logout_redirect_uri")).toBe("https://app.test/");
    expect(location.searchParams.get("client_id")).toBe(fixture.clientId);
    expect(session.destructions).toBe(1);
    expect(session.has(AUTH_KEY)).toBe(false);
  });

  it("falls back to local logout when the session has no auth record", async () => {
    const response = await app.request("https://app.test/api/auth/logout", {
      method: "POST",
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
  });

  it("does not accept GET logout", async () => {
    const response = await app.request("https://app.test/api/auth/logout");
    expect(response.status).toBe(404);
    expect(session.destructions).toBe(0);
  });

  it("ignores cross-site logout requests", async () => {
    await writeAuth(session, makeRecord());
    const response = await app.request("https://app.test/api/auth/logout", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(session.destructions).toBe(0);
    expect(session.has(AUTH_KEY)).toBe(true);
  });

  it("ignores logout requests with a foreign origin", async () => {
    await writeAuth(session, makeRecord());
    const response = await app.request("https://app.test/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(session.destructions).toBe(0);
    expect(session.has(AUTH_KEY)).toBe(true);
  });

  it("returns 401 from /api/me when signed out", async () => {
    const response = await app.request("https://app.test/api/me");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("returns the user from /api/me when signed in", async () => {
    const record = makeRecord();
    await writeAuth(session, record);
    const response = await app.request("https://app.test/api/me");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: record.user });
    expect(testState.setSharedLocalsUser).toHaveBeenCalledWith(record.user);
  });
});
