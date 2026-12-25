import { env } from "cloudflare:workers";

interface SessionKv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface SessionKvDriverConfig {
  binding: string | SessionKv;
  ttl: number;
}

export default function sessionKvDriver(config: SessionKvDriverConfig) {
  const kv =
    typeof config.binding === "string"
      ? (env as unknown as Record<string, SessionKv>)[config.binding]
      : config.binding;
  return {
    async getItem(key: string) {
      const value = await kv.get(key);
      return value ?? undefined;
    },
    async setItem(key: string, value: string) {
      await kv.put(key, value, { expirationTtl: config.ttl });
    },
    async removeItem(key: string) {
      await kv.delete(key);
    },
  };
}
