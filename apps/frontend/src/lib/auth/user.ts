import { z } from "astro/zod";

export interface AuthUser {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean | null;
  picture: string | null;
  username: string | null;
}

export interface IdentityProfile {
  subject: string;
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

export function toIdentityProfile(claims: Record<string, unknown>): IdentityProfile {
  const subject = optionalString(claims.sub);
  if (!subject) {
    throw new Error("missing_sub");
  }

  return {
    subject,
    name: optionalString(claims.name),
    email: optionalString(claims.email),
    emailVerified: optionalBoolean(claims.email_verified),
    picture: optionalString(claims.picture),
    username: optionalString(claims.username),
  };
}

export function toAuthUser(id: string, profile: IdentityProfile): AuthUser {
  return {
    id,
    name: profile.name,
    email: profile.email,
    emailVerified: profile.emailVerified,
    picture: profile.picture,
    username: profile.username,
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
