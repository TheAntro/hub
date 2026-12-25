import { z } from "astro/zod";
import { authRecordSchema, type AuthRecord } from "./user";

export const PENDING_LOGIN_KEY = "pendingLogin";
export const AUTH_KEY = "auth";
export const PENDING_LOGIN_TTL_SECONDS = 600;

export interface AuthSession {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, options?: { ttl?: number }): void;
  delete(key: string): void;
  destroy(): void;
  regenerate(): Promise<void>;
}

export const pendingLoginSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(1),
  returnTo: z.string().min(1),
});

export type PendingLogin = z.infer<typeof pendingLoginSchema>;

export async function readAuth(session: AuthSession | null | undefined): Promise<AuthRecord | null> {
  if (!session) {
    return null;
  }

  let raw: unknown;
  try {
    raw = await session.get(AUTH_KEY);
  } catch {
    return null;
  }

  const parsed = authRecordSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function writeAuth(session: AuthSession, record: AuthRecord): Promise<void> {
  const validRecord = authRecordSchema.parse(record);
  await session.regenerate();
  session.set(AUTH_KEY, validRecord);
}

export async function setPendingLogin(
  session: AuthSession,
  pending: PendingLogin,
): Promise<void> {
  session.set(PENDING_LOGIN_KEY, pendingLoginSchema.parse(pending), {
    ttl: PENDING_LOGIN_TTL_SECONDS,
  });
}

export async function takePendingLogin(
  session: AuthSession | null | undefined,
): Promise<PendingLogin | null> {
  if (!session) {
    return null;
  }

  let raw: unknown;
  try {
    raw = await session.get(PENDING_LOGIN_KEY);
  } catch {
    return null;
  }
  if (raw === undefined) {
    return null;
  }

  try {
    session.delete(PENDING_LOGIN_KEY);
  } catch {
    return null;
  }

  const parsed = pendingLoginSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
