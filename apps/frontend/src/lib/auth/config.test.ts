import { describe, expect, it, vi } from "vitest";
import { getAuthConfig } from "./config";

const env = vi.hoisted(() => ({ secret: "app-secret" as string | undefined }));

vi.mock("astro:env/server", () => ({
  LOGTO_ENDPOINT: "https://idp.example.com/",
  LOGTO_CLIENT_ID: "app-id",
  get LOGTO_CLIENT_SECRET() {
    return env.secret;
  },
}));

describe("auth config", () => {
  it("derives the OIDC issuer from the endpoint's /oidc path, as Logto serves it", () => {
    expect(getAuthConfig().issuer.href).toBe("https://idp.example.com/oidc");
  });

  it("requests the openid profile email scopes", () => {
    expect(getAuthConfig().scopes).toBe("openid profile email");
  });

  it("rejects a missing client secret at runtime", () => {
    env.secret = undefined;
    expect(() => getAuthConfig()).toThrow("missing_logto_client_secret");
    env.secret = "app-secret";
  });
});
