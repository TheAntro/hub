import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { generateKeyPairSync, sign } from "node:crypto";
import { ensureTlsCert, tlsCertPath, tlsKeyPath } from "./tls.mjs";

ensureTlsCert();

const port = 4310;
const host = "127.0.0.1";
const issuer = `https://${host}:${port}/oidc`;
const clientId = "49bux6e2oi9fkuj61ap81";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicJwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "e2e-key",
  alg: "RS256",
  use: "sig",
};

const metadata = {
  issuer,
  authorization_endpoint: `${issuer}/auth`,
  token_endpoint: `${issuer}/token`,
  jwks_uri: `${issuer}/jwks`,
  userinfo_endpoint: `${issuer}/me`,
  end_session_endpoint: `${issuer}/session/end`,
  response_types_supported: ["code"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256"],
  token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
  code_challenge_methods_supported: ["S256"],
  grant_types_supported: ["authorization_code"],
};

function base64Url(input) {
  return Buffer.from(typeof input === "string" ? input : input).toString("base64url");
}

function signJwt(claims) {
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "e2e-key" }));
  const payload = base64Url(JSON.stringify(claims));
  const input = `${header}.${payload}`;
  const signature = sign("RSA-SHA256", Buffer.from(input), privateKey);
  return `${input}.${base64Url(signature)}`;
}

function sendJson(response, body, status = 200) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function redirectToCallback(response, params) {
  const state = params.get("state") ?? "";
  const nonce = params.get("nonce") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "http://localhost:4321/api/auth/callback";
  const callback = new URL(redirectUri);
  callback.searchParams.set("code", `e2e-${nonce}`);
  callback.searchParams.set("state", state);
  response.writeHead(302, { location: callback.toString() });
  response.end();
}

const server = createServer(
  {
    key: readFileSync(tlsKeyPath),
    cert: readFileSync(tlsCertPath),
  },
  async (request, response) => {
    const url = new URL(request.url ?? "/", `http://${host}:${port}`);

    if (
      request.method === "GET" &&
      (url.pathname === "/oidc/.well-known/openid-configuration" ||
        url.pathname === "/oidc/.well-known/oauth-authorization-server")
    ) {
      sendJson(response, metadata);
      return;
    }

    if (request.method === "GET" && url.pathname === "/oidc/jwks") {
      sendJson(response, { keys: [publicJwk] });
      return;
    }

    if (request.method === "GET" && url.pathname === "/oidc/auth") {
      redirectToCallback(response, url.searchParams);
      return;
    }

    if (request.method === "POST" && url.pathname === "/oidc/token") {
      const params = new URLSearchParams(await readBody(request));
      const code = params.get("code") ?? "";
      const nonce = code.startsWith("e2e-") ? code.slice(4) : "";
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: issuer,
        sub: "e2e-user",
        aud: clientId,
        iat: now,
        exp: now + 3600,
        nonce,
        name: "E2E User",
        email: "e2e@example.com",
        email_verified: true,
        picture: "https://example.com/e2e.png",
        username: "e2e",
      };
      sendJson(response, {
        access_token: "e2e-access-token",
        token_type: "Bearer",
        expires_in: 3600,
        id_token: signJwt(claims),
      });
      return;
    }

    sendJson(response, { error: "not_found" }, 404);
  },
);

server.listen(port, host, () => {
  console.log(`mock IdP listening at ${issuer}`);
});
