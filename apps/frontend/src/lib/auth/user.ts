import { z } from "astro/zod";

export interface AuthUser {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean | null;
  picture: string | null;
  username: string | null;
}

export type AuthVariables = {
  user: AuthUser | null;
};

export type AuthEnv = {
  Variables: AuthVariables;
};

const optionalString = (value: unknown): string | null =>
  typeof value === "string" ? value : null;

const optionalBoolean = (value: unknown): boolean | null =>
  typeof value === "boolean" ? value : null;

export function toAuthUser(claims: Record<string, unknown>): AuthUser {
  const id = optionalString(claims.sub);
  if (!id) {
    throw new Error("missing_sub");
  }

  return {
    id,
    name: optionalString(claims.name),
    email: optionalString(claims.email),
    emailVerified: optionalBoolean(claims.email_verified),
    picture: optionalString(claims.picture),
    username: optionalString(claims.username),
  };
}

export const authUserSchema = z.object({
  id: z.string().min(1),
  name: z.string().nullable(),
  email: z.string().nullable(),
  emailVerified: z.boolean().nullable(),
  picture: z.string().nullable(),
  username: z.string().nullable(),
});

export const authRecordSchema = z.object({
  user: authUserSchema,
  idToken: z.string().min(1),
});

export type AuthRecord = z.infer<typeof authRecordSchema>;
