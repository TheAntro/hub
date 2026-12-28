import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { createDatabase } from "./client";
import { userIdentities, users } from "./schema";
import { persistLogin } from "./users";

const issuer = "https://idp.test/oidc";

describe("persistLogin", () => {
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_identities"),
      env.DB.prepare("DELETE FROM users"),
    ]);
  });

  it("creates a user and a linked identity on first login", async () => {
    const db = createDatabase(env.DB);
    const user = await persistLogin(db, issuer, "subject-1");

    expect(user.id).toBeTruthy();
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);

    const identities = await db.select().from(userIdentities);
    expect(identities).toHaveLength(1);
    expect(identities[0]).toMatchObject({
      userId: user.id,
      issuer,
      subject: "subject-1",
    });
  });

  it("returns the same user and updates the activity timestamp on later logins", async () => {
    const db = createDatabase(env.DB);
    const first = await persistLogin(db, issuer, "subject-1");
    await db
      .update(users)
      .set({ updatedAt: new Date(0) })
      .where(eq(users.id, first.id));

    const second = await persistLogin(db, issuer, "subject-1");

    expect(second.id).toBe(first.id);
    expect(second.updatedAt.getTime()).toBeGreaterThan(0);
    expect(await db.select().from(users)).toHaveLength(1);
    expect(await db.select().from(userIdentities)).toHaveLength(1);
  });

  it("treats the same subject on another issuer as a separate user", async () => {
    const db = createDatabase(env.DB);
    const first = await persistLogin(db, issuer, "subject-1");
    const second = await persistLogin(db, "https://other.test/oidc", "subject-1");

    expect(second.id).not.toBe(first.id);
    expect(await db.select().from(users)).toHaveLength(2);
    expect(await db.select().from(userIdentities)).toHaveLength(2);
  });
});
