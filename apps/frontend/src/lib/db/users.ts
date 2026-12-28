import { and, eq } from "drizzle-orm";
import type { Database } from "./client";
import { userIdentities, users, type UserRow } from "./schema";

async function findIdentity(db: Database, issuer: string, subject: string) {
  return db
    .select({ user: users })
    .from(userIdentities)
    .innerJoin(users, eq(userIdentities.userId, users.id))
    .where(and(eq(userIdentities.issuer, issuer), eq(userIdentities.subject, subject)))
    .get();
}

async function touchUser(db: Database, userId: string): Promise<UserRow> {
  const [row] = await db
    .update(users)
    .set({ updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();
  if (!row) {
    throw new Error("user_not_found");
  }
  return row;
}

export async function persistLogin(
  db: Database,
  issuer: string,
  subject: string,
): Promise<UserRow> {
  const existing = await findIdentity(db, issuer, subject);
  if (existing) {
    return touchUser(db, existing.user.id);
  }

  const userId = crypto.randomUUID();
  const now = new Date();
  try {
    await db.batch([
      db.insert(users).values({ id: userId, createdAt: now, updatedAt: now }),
      db.insert(userIdentities).values({
        id: crypto.randomUUID(),
        userId,
        issuer,
        subject,
        createdAt: now,
      }),
    ]);
  } catch (error) {
    const raced = await findIdentity(db, issuer, subject);
    if (!raced) {
      throw error;
    }
    return touchUser(db, raced.user.id);
  }

  return { id: userId, createdAt: now, updatedAt: now };
}
