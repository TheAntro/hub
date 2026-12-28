import * as client from "openid-client";
import type { AuthConfig } from "./config";
import type { PendingLogin } from "./session";
import { toIdentityProfile, type IdentityProfile } from "./user";

let configurationPromise: Promise<client.Configuration> | undefined;

async function getConfiguration(config: AuthConfig): Promise<client.Configuration> {
  if (!configurationPromise) {
    configurationPromise = client
      .discovery(config.issuer, config.clientId, config.clientSecret)
      .then((configuration) => {
        client.enableNonRepudiationChecks(configuration);
        return configuration;
      })
      .catch((error: unknown) => {
        configurationPromise = undefined;
        throw error;
      });
  }
  return configurationPromise;
}

export interface LoginStart {
  url: URL;
  state: string;
  nonce: string;
  codeVerifier: string;
}

export async function startLogin(config: AuthConfig, redirectUri: string): Promise<LoginStart> {
  const configuration = await getConfiguration(config);
  const codeVerifier = client.randomPKCECodeVerifier();
  const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
  const state = client.randomState();
  const nonce = client.randomNonce();
  const url = client.buildAuthorizationUrl(configuration, {
    redirect_uri: redirectUri,
    scope: config.scopes,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    state,
    nonce,
  });
  return { url, state, nonce, codeVerifier };
}

export interface LoginResult {
  profile: IdentityProfile;
  idToken: string;
}

export async function completeLogin(
  config: AuthConfig,
  currentUrl: URL,
  pending: Pick<PendingLogin, "state" | "nonce" | "codeVerifier">,
): Promise<LoginResult> {
  const configuration = await getConfiguration(config);
  const tokens = await client.authorizationCodeGrant(configuration, currentUrl, {
    pkceCodeVerifier: pending.codeVerifier,
    expectedState: pending.state,
    expectedNonce: pending.nonce,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (!claims) {
    throw new Error("missing_id_token");
  }

  if (!tokens.id_token) {
    throw new Error("missing_id_token");
  }
  return {
    profile: toIdentityProfile(claims),
    idToken: tokens.id_token,
  };
}

export async function buildLogoutUrl(
  config: AuthConfig,
  origin: string,
  idToken: string,
): Promise<URL> {
  const configuration = await getConfiguration(config);
  return client.buildEndSessionUrl(configuration, {
    id_token_hint: idToken,
    post_logout_redirect_uri: `${origin}/`,
  });
}
