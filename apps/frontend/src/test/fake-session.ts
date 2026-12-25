import type { AuthSession } from "@/lib/auth/session";

export class FakeSession implements AuthSession {
  private readonly store = new Map<string, unknown>();
  regenerations = 0;
  destructions = 0;
  lastSetOptions = new Map<string, { ttl?: number } | undefined>();

  async get(key: string): Promise<unknown> {
    return this.store.get(key);
  }

  set(key: string, value: unknown, options?: { ttl?: number }): void {
    this.store.set(key, value);
    this.lastSetOptions.set(key, options);
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  destroy(): void {
    this.destructions += 1;
    this.store.clear();
  }

  async regenerate(): Promise<void> {
    this.regenerations += 1;
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}
