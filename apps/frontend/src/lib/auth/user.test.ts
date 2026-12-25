import { describe, expect, it } from "vitest";
import { authRecordSchema, toAuthUser } from "./user";

describe("toAuthUser", () => {
  it("maps all standard claims", () => {
    expect(
      toAuthUser({
        sub: "user-1",
        name: "Ada Lovelace",
        email: "ada@example.com",
        email_verified: true,
        picture: "https://example.com/ada.png",
        username: "ada",
      }),
    ).toEqual({
      id: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: true,
      picture: "https://example.com/ada.png",
      username: "ada",
    });
  });

  it("maps missing optional claims to nulls", () => {
    expect(toAuthUser({ sub: "user-1" })).toEqual({
      id: "user-1",
      name: null,
      email: null,
      emailVerified: null,
      picture: null,
      username: null,
    });
  });

  it("keeps a false email_verified claim", () => {
    expect(toAuthUser({ sub: "user-1", email_verified: false }).emailVerified).toBe(false);
  });

  it.each([{}, { sub: "" }, { sub: 42 }, { sub: null }])(
    "rejects a missing or invalid subject in %j",
    (claims) => {
      expect(() => toAuthUser(claims)).toThrow("missing_sub");
    },
  );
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
