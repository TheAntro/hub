import { describe, expect, it } from "vitest";
import { authRecordSchema, toAuthUser, toIdentityProfile } from "./user";

describe("toIdentityProfile", () => {
  it("maps all standard claims", () => {
    expect(
      toIdentityProfile({
        sub: "user-1",
        name: "Ada Lovelace",
        email: "ada@example.com",
        email_verified: true,
        picture: "https://example.com/ada.png",
        username: "ada",
      }),
    ).toEqual({
      subject: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: "https://example.com/ada.png",
      username: "ada",
    });
  });

  it("maps missing optional claims to nulls", () => {
    expect(toIdentityProfile({ sub: "user-1" })).toEqual({
      subject: "user-1",
      name: null,
      email: null,
      emailVerified: null,
      picture: null,
      username: null,
    });
  });

  it("keeps a false email_verified claim", () => {
    expect(toIdentityProfile({ sub: "user-1", email_verified: false }).emailVerified).toBe(false);
  });

  it.each([{}, { sub: "" }, { sub: 42 }, { sub: null }])(
    "rejects a missing or invalid subject in %j",
    (claims) => {
      expect(() => toIdentityProfile(claims)).toThrow("missing_sub");
    },
  );
});

describe("toAuthUser", () => {
  it("sets the app user id and carries Logto profile claims", () => {
    expect(
      toAuthUser("local-user-1", {
        subject: "user-1",
        name: "Ada Lovelace",
        email: "ada@example.com",
        emailVerified: true,
        picture: "https://example.com/ada.png",
        username: "ada",
      }),
    ).toEqual({
      id: "local-user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: "https://example.com/ada.png",
      username: "ada",
    });
  });
});

describe("authRecordSchema", () => {
  const record = {
    user: {
      id: "user-1",
      name: null,
      email: null,
      emailVerified: null,
      picture: null,
      username: null,
    },
    idToken: "id-token",
  };

  it("accepts a valid persisted record", () => {
    expect(authRecordSchema.safeParse(record).success).toBe(true);
  });

  it("rejects records with a missing token or bad user", () => {
    expect(authRecordSchema.safeParse({ ...record, idToken: "" }).success).toBe(false);
    expect(
      authRecordSchema.safeParse({ ...record, user: { ...record.user, id: "" } }).success,
    ).toBe(false);
  });
});
