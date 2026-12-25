import { LOGTO_CLIENT_ID, LOGTO_CLIENT_SECRET, LOGTO_ENDPOINT } from "astro:env/server";

export interface AuthConfig {
  issuer: URL;
  clientId: string;
  clientSecret: string;
  scopes: string;
}

const AUTH_SCOPES = "openid profile email";

export function getAuthConfig(): AuthConfig {
  if (!LOGTO_CLIENT_SECRET) {
    throw new Error("missing_logto_client_secret");
  }

  return {
    issuer: new URL("/oidc", LOGTO_ENDPOINT),
    clientId: LOGTO_CLIENT_ID,
    clientSecret: LOGTO_CLIENT_SECRET,
    scopes: AUTH_SCOPES,
  };
}
