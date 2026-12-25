import type { Context, MiddlewareHandler } from "hono";
import { getFetchState } from "astro/hono";
import type { AuthEnv, AuthUser } from "./user";
import type { AuthSession } from "./session";

export function getSession(c: Context<AuthEnv>): AuthSession | undefined {
  return getFetchState(c).getAPIContext().session as unknown as AuthSession | undefined;
}

export function setSharedLocalsUser(c: Context<AuthEnv>, user: AuthUser | null): void {
  getFetchState(c).locals.user = user;
}

export const attachSessionCookies: MiddlewareHandler<AuthEnv> = async (c, next) => {
  await next();
  const state = getFetchState(c);
  if (state.response !== undefined) {
    return;
  }
  for (const cookie of state.cookies.headers()) {
    c.header("Set-Cookie", cookie, { append: true });
  }
};
