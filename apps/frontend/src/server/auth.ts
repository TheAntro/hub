import { Hono, type MiddlewareHandler } from "hono";
import { getSession, setSharedLocalsUser } from "@/lib/auth/bridge";
import { getAuthConfig } from "@/lib/auth/config";
import { completeLogin, buildLogoutUrl, startLogin } from "@/lib/auth/oidc";
import { sanitizeReturnTo } from "@/lib/auth/return-to";
import { readAuth, setPendingLogin, takePendingLogin, writeAuth } from "@/lib/auth/session";
import { toAuthUser, type AuthEnv } from "@/lib/auth/user";
import { getDatabase } from "@/lib/db/client";
import { persistLogin } from "@/lib/db/users";

export const authRoutes = new Hono<AuthEnv>();

authRoutes.get("/login", async (c) => {
  const session = getSession(c);
  if (!session) {
    return c.redirect("/?error=unavailable", 302);
  }

  const returnTo = sanitizeReturnTo(c.req.query("returnTo"));
  try {
    const existing = await readAuth(session);
    if (existing) {
      return c.redirect(returnTo, 302);
    }

    const origin = new URL(c.req.url).origin;
    const config = getAuthConfig();
    const login = await startLogin(config, `${origin}/api/auth/callback`);
    await setPendingLogin(session, {
      state: login.state,
      nonce: login.nonce,
      codeVerifier: login.codeVerifier,
      returnTo,
    });
    return c.redirect(login.url.toString(), 302);
  } catch (error) {
    console.error("auth login failed", error instanceof Error ? error.name : "unknown");
    return c.redirect("/?error=login_failed", 302);
  }
});

authRoutes.get("/callback", async (c) => {
  const session = getSession(c);
  if (!session) {
    return c.redirect("/api/auth/login?error=unavailable", 302);
  }

  const pending = await takePendingLogin(session);
  if (!pending) {
    return c.redirect("/api/auth/login?error=expired", 302);
  }

  try {
    const config = getAuthConfig();
    const result = await completeLogin(config, new URL(c.req.url), pending);
    const persisted = await persistLogin(
      getDatabase(),
      config.issuer.href,
      result.profile.subject,
    );
    await writeAuth(session, {
      user: toAuthUser(persisted.id, result.profile),
      idToken: result.idToken,
    });
    return c.redirect(sanitizeReturnTo(pending.returnTo), 302);
  } catch (error) {
    console.error("auth callback failed", error instanceof Error ? error.name : "unknown");
    return c.redirect("/api/auth/login?error=failed", 302);
  }
});

authRoutes.post("/logout", async (c) => {
  const requestOrigin = new URL(c.req.url).origin;
  const site = c.req.header("sec-fetch-site");
  const origin = c.req.header("origin");
  if (site === "cross-site" || (origin !== undefined && origin !== requestOrigin)) {
    return c.redirect("/", 302);
  }
  const session = getSession(c);
  const record = await readAuth(session);
  if (session) {
    session.destroy();
  }
  if (record) {
    try {
      const logoutUrl = await buildLogoutUrl(getAuthConfig(), requestOrigin, record.idToken);
      return c.redirect(logoutUrl.toString(), 302);
    } catch (error) {
      console.error("auth logout redirect failed", error instanceof Error ? error.name : "unknown");
    }
  }
  return c.redirect("/", 302);
});

export const withUser: MiddlewareHandler<AuthEnv> = async (c, next) => {
  const session = getSession(c);
  const auth = await readAuth(session);
  const user = auth?.user ?? null;
  c.set("user", user);
  setSharedLocalsUser(c, user);
  await next();
};

export const requireUserPage: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (!c.var.user) {
    const url = new URL(c.req.url);
    const returnTo = sanitizeReturnTo(`${url.pathname}${url.search}`);
    const loginUrl = `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
    return c.redirect(loginUrl, 302);
  }
  await next();
};

export const requireUserApi: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (!c.var.user) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
};
