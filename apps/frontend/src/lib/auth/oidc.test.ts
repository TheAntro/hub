import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createOidcFixture, type OidcFixture } from "@/test/oidc-fixture";
import { completeLogin, buildLogoutUrl, startLogin } from "./oidc";

const redirectUri = "https://app.test/api/auth/callback";

function callbackUrl(state: string, code = "auth-code"): URL {
  const url = new URL(redirectUri);
  url.searchParams.set("code", code);
  url.searchParams.set("state", state);
  return url;
}

async function s256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Buffer.from(digest).toString("base64url");
}

describe("OIDC login", () => {
  let fixture: OidcFixture;

  beforeAll(async () => {
    fixture = await createOidcFixture();
    vi.stubGlobal("fetch", fixture.fetch);
  });

  beforeEach(() => {
    fixture.reset();
  });

  it("builds an authorization URL with PKCE, state, nonce, scopes and redirect uri", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    expect(`${login.url.origin}${login.url.pathname}`).toBe(
      "https://auth.test/oidc/auth",
    );
    expect(login.url.searchParams.get("client_id")).toBe(fixture.clientId);
    expect(login.url.searchParams.get("redirect_uri")).toBe(redirectUri);
    expect(login.url.searchParams.get("scope")).toBe("openid profile email");
    expect(login.url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(login.url.searchParams.get("code_challenge")).toBe(
      await s256(login.codeVerifier),
    );
    expect(login.url.searchParams.get("state")).toBe(login.state);
    expect(login.url.searchParams.get("nonce")).toBe(login.nonce);
    expect(login.state).toBeTruthy();
    expect(login.nonce).toBeTruthy();
    expect(login.codeVerifier).toBeTruthy();
  });

  it("completes the authorization code grant and maps the user", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    fixture.nonce = login.nonce;
    const record = await completeLogin(
      fixture.config,
      callbackUrl(login.state),
      login,
    );
    expect(record.profile).toEqual({
      subject: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: "https://example.com/ada.png",
      username: "ada",
    });
    expect(record.idToken.split(".")).toHaveLength(3);
    expect(fixture.calls.token).toHaveLength(1);
    const tokenBody = fixture.calls.token[0]!;
    expect(tokenBody.get("grant_type")).toBe("authorization_code");
    expect(tokenBody.get("code")).toBe("auth-code");
    expect(tokenBody.get("code_verifier")).toBe(login.codeVerifier);
    expect(tokenBody.get("client_id")).toBe(fixture.clientId);
    expect(tokenBody.get("client_secret")).toBe(fixture.clientSecret);
  });

  it("rejects a callback with the wrong state", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    fixture.nonce = login.nonce;
    await expect(
      completeLogin(fixture.config, callbackUrl("wrong-state"), login),
    ).rejects.toThrow();
  });

  it("rejects an ID token with the wrong nonce", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    fixture.nonce = "different-nonce";
    await expect(
      completeLogin(fixture.config, callbackUrl(login.state), login),
    ).rejects.toThrow();
  });

  it("rejects an expired ID token", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    fixture.nonce = login.nonce;
    fixture.claimsOverride = { exp: Math.floor(Date.now() / 1000) - 3600 };
    await expect(
      completeLogin(fixture.config, callbackUrl(login.state), login),
    ).rejects.toThrow();
  });

  it("rejects an ID token for another audience", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    fixture.nonce = login.nonce;
    fixture.claimsOverride = { aud: "another-client" };
    await expect(
      completeLogin(fixture.config, callbackUrl(login.state), login),
    ).rejects.toThrow();
  });

  it("rejects an ID token signed by the wrong key", async () => {
    const login = await startLogin(fixture.config, redirectUri);
    fixture.nonce = login.nonce;
    fixture.signingKey = fixture.alternateKey;
    await expect(
      completeLogin(fixture.config, callbackUrl(login.state), login),
    ).rejects.toThrow();
  });

  it("re-discovers after a failed discovery request", async () => {
    vi.resetModules();
    const freshOidc = await import("./oidc");
    let attempts = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("unavailable", { status: 503 });
      }
      return fixture.fetch(input, init);
    });

    try {
      await expect(freshOidc.startLogin(fixture.config, redirectUri)).rejects.toThrow();
      const login = await freshOidc.startLogin(fixture.config, redirectUri);
      expect(`${login.url.origin}${login.url.pathname}`).toBe(
        "https://auth.test/oidc/auth",
      );
      expect(attempts).toBeGreaterThanOrEqual(2);
    } finally {
      vi.stubGlobal("fetch", fixture.fetch);
    }
  });
});

describe("OIDC logout", () => {
  let fixture: OidcFixture;

  beforeAll(async () => {
    fixture = await createOidcFixture();
    vi.stubGlobal("fetch", fixture.fetch);
  });

  beforeEach(() => {
    fixture.reset();
  });

  it("builds an end-session URL with the id token hint and a same-origin return", async () => {
    const url = await buildLogoutUrl(fixture.config, "https://app.test", "id-token");
    expect(`${url.origin}${url.pathname}`).toBe("https://auth.test/oidc/session/end");
    expect(url.searchParams.get("id_token_hint")).toBe("id-token");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe("https://app.test/");
    expect(url.searchParams.get("client_id")).toBe(fixture.clientId);
  });
});
