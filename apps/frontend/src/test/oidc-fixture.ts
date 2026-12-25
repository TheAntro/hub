import type { AuthConfig } from "@/lib/auth/config";

const encoder = new TextEncoder();

function base64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  return Buffer.from(bytes).toString("base64url");
}

async function generateRsaKeyPair() {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return {
    privateKey: pair.privateKey,
    publicJwk: { ...jwk, kid: "test-key", alg: "RS256", use: "sig" },
  };
}

export interface SignedKey {
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string; alg: string; use: string };
}

async function signJwt(key: SignedKey, claims: Record<string, unknown>): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: key.publicJwk.kid }));
  const payload = base64Url(JSON.stringify(claims));
  const signingInput = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key.privateKey,
    encoder.encode(signingInput),
  );
  return `${signingInput}.${base64Url(new Uint8Array(signature))}`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function parseRequestBody(body: BodyInit | null | undefined): URLSearchParams {
  if (body instanceof URLSearchParams) {
    return body;
  }
  if (typeof body === "string") {
    return new URLSearchParams(body);
  }
  return new URLSearchParams();
}

export interface OidcFixture {
  clientId: string;
  clientSecret: string;
  config: AuthConfig;
  alternateKey: SignedKey;
  signingKey: SignedKey;
  calls: { token: URLSearchParams[] };
  nonce: string;
  claimsOverride: Record<string, unknown>;
  tokenError: Response | null;
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  reset: () => void;
}

export async function createOidcFixture(): Promise<OidcFixture> {
  const issuer = "https://auth.test";
  const clientId = "test-client-id";
  const clientSecret = "test-client-secret";
  const primaryKey = await generateRsaKeyPair();
  const alternateKey = await generateRsaKeyPair();

  const metadata = {
    issuer,
    authorization_endpoint: `${issuer}/oidc/auth`,
    token_endpoint: `${issuer}/oidc/token`,
    jwks_uri: `${issuer}/oidc/jwks`,
    userinfo_endpoint: `${issuer}/oidc/me`,
    end_session_endpoint: `${issuer}/oidc/session/end`,
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    code_challenge_methods_supported: ["S256"],
    grant_types_supported: ["authorization_code"],
  };

  const calls: OidcFixture["calls"] = { token: [] };

  const fixture: OidcFixture = {
    clientId,
    clientSecret,
    config: {
      issuer: new URL(issuer),
      clientId,
      clientSecret,
      scopes: "openid profile email",
    },
    alternateKey,
    signingKey: primaryKey,
    calls,
    nonce: "",
    claimsOverride: {},
    tokenError: null,
    reset() {
      calls.token.length = 0;
      fixture.nonce = "";
      fixture.claimsOverride = {};
      fixture.tokenError = null;
      fixture.signingKey = primaryKey;
    },
    async fetch(input, init) {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const method =
        init?.method ?? (input instanceof Request ? input.method : "GET");

      if (
        method === "GET" &&
        (url === `${issuer}/.well-known/openid-configuration` ||
          url === `${issuer}/.well-known/oauth-authorization-server`)
      ) {
        return jsonResponse(metadata);
      }

      if (method === "GET" && url === metadata.jwks_uri) {
        return jsonResponse({ keys: [primaryKey.publicJwk] });
      }

      if (method === "POST" && url === metadata.token_endpoint) {
        calls.token.push(parseRequestBody(init?.body));
        if (fixture.tokenError) {
          return fixture.tokenError;
        }
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          iss: issuer,
          sub: "user-1",
          aud: clientId,
          iat: now,
          exp: now + 3600,
          nonce: fixture.nonce,
          name: "Ada Lovelace",
          email: "ada@example.com",
          email_verified: true,
          picture: "https://example.com/ada.png",
          username: "ada",
          ...fixture.claimsOverride,
        };
        const idToken = await signJwt(fixture.signingKey, claims);
        return jsonResponse({
          access_token: "access-token",
          token_type: "Bearer",
          expires_in: 3600,
          id_token: idToken,
        });
      }

      throw new Error(`Unexpected OIDC fixture request: ${method} ${url}`);
    },
  };

  return fixture;
}
