import { describe, expect, it } from "vitest";
import driver, { type SessionKvDriverConfig } from "./session-kv-driver";

function fakeKv() {
  const store = new Map<string, string>();
  const puts: Array<{ key: string; value: string; options: unknown }> = [];
  return {
    puts,
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string, options: unknown) => {
      puts.push({ key, value, options });
      store.set(key, value);
    },
    delete: async (key: string) => {
      store.delete(key);
    },
  };
}

describe("session KV driver", () => {
  it("writes values with a physical expirationTtl", async () => {
    const kv = fakeKv();
    const config: SessionKvDriverConfig = { binding: kv as never, ttl: 604800 };
    const storage = driver(config);

    await storage.setItem("session-1", "serialized");

    expect(kv.puts).toEqual([
      { key: "session-1", value: "serialized", options: { expirationTtl: 604800 } },
    ]);
    expect(await storage.getItem("session-1")).toBe("serialized");
  });

  it("reads missing values as undefined and deletes values", async () => {
    const kv = fakeKv();
    const storage = driver({ binding: kv as never, ttl: 604800 });

    expect(await storage.getItem("missing")).toBeUndefined();
    await storage.setItem("session-1", "serialized");
    await storage.removeItem("session-1");
    expect(await storage.getItem("session-1")).toBeUndefined();
  });

  it("resolves a string binding name through the worker env", async () => {
    const storage = driver({ binding: "SESSION", ttl: 604800 });
    await storage.setItem("session-env-test", "serialized");
    expect(await storage.getItem("session-env-test")).toBe("serialized");
    await storage.removeItem("session-env-test");
  });
});
