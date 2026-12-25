import { describe, expect, it } from "vitest";
import { FakeSession } from "@/test/fake-session";
import {
  AUTH_KEY,
  PENDING_LOGIN_KEY,
  readAuth,
  setPendingLogin,
  takePendingLogin,
  writeAuth,
} from "./session";
import type { AuthRecord } from "./user";

const user = {
  id: "user-1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  emailVerified: true,
  picture: null,
  username: "ada",
};

function makeRecord(): AuthRecord {
  return { user, idToken: "id-token" };
}

describe("auth session", () => {
  it("round-trips a valid auth record", async () => {
    const session = new FakeSession();
    const record = makeRecord();
    await writeAuth(session, record);
    expect(await readAuth(session)).toEqual(record);
  });

  it("treats corrupt or missing auth data as signed out", async () => {
    const session = new FakeSession();
    expect(await readAuth(session)).toBeNull();
    session.set(AUTH_KEY, { nope: true });
    expect(await readAuth(session)).toBeNull();
    session.set(AUTH_KEY, "not-an-object");
    expect(await readAuth(session)).toBeNull();
  });

  it("regenerates the session before writing auth", async () => {
    const session = new FakeSession();
    const record = makeRecord();
    await writeAuth(session, record);
    expect(session.regenerations).toBe(1);
    expect(await session.get(AUTH_KEY)).toEqual(record);
  });

  it("stores pending login with a ten minute ttl", async () => {
    const session = new FakeSession();
    const pending = {
      state: "state",
      nonce: "nonce",
      codeVerifier: "verifier",
      returnTo: "/app",
    };
    await setPendingLogin(session, pending);
    expect(session.lastSetOptions.get(PENDING_LOGIN_KEY)).toEqual({ ttl: 600 });
    expect(await session.get(PENDING_LOGIN_KEY)).toEqual(pending);
  });

  it("consumes pending login exactly once", async () => {
    const session = new FakeSession();
    const pending = {
      state: "state",
      nonce: "nonce",
      codeVerifier: "verifier",
      returnTo: "/app",
    };
    await setPendingLogin(session, pending);
    expect(await takePendingLogin(session)).toEqual(pending);
    expect(await takePendingLogin(session)).toBeNull();
    expect(await session.get(PENDING_LOGIN_KEY)).toBeUndefined();
  });

  it("rejects corrupt pending login data", async () => {
    const session = new FakeSession();
    session.set(PENDING_LOGIN_KEY, { state: "only-state" });
    expect(await takePendingLogin(session)).toBeNull();
    expect(await session.get(PENDING_LOGIN_KEY)).toBeUndefined();
  });
});
