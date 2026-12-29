import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ensureTlsCert } from "./tls.mjs";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const databaseId = "d385a152-aad6-4a9a-a843-07e03372cc52";

function runMigrations(): void {
  const result = spawnSync(
    "pnpm",
    ["--filter", "@antro/hub-astro", "exec", "cf", "d1", "migrations", "apply", databaseId, "--local"],
    {
      cwd: repoRoot,
      stdio: "inherit",
      env: { ...process.env, CF_SEND_TELEMETRY: "false" },
    },
  );
  if (result.status !== 0) {
    throw new Error(`D1 migrations failed with exit code ${result.status ?? 1}`);
  }
}

export function clearE2eGoals(): void {
  const d1Dir = path.resolve(
    import.meta.dirname,
    "../.cloudflare/state/v3/d1/miniflare-D1DatabaseObject",
  );
  if (!existsSync(d1Dir)) {
    return;
  }
  for (const file of readdirSync(d1Dir)) {
    if (!file.endsWith(".sqlite") || file === "metadata.sqlite") {
      continue;
    }
    const db = new DatabaseSync(path.join(d1Dir, file));
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => String(row.name));
      if (!tables.includes("goals") || !tables.includes("user_identities")) {
        continue;
      }
      const userIds = db
        .prepare("SELECT user_id FROM user_identities WHERE subject = ?")
        .all("e2e-user")
        .map((row) => String(row.user_id));
      for (const userId of userIds) {
        db.prepare(
          "DELETE FROM task_completions WHERE task_id IN (SELECT id FROM tasks WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?))",
        ).run(userId);
        db.prepare(
          "DELETE FROM tasks WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)",
        ).run(userId);
        db.prepare("DELETE FROM goals WHERE user_id = ?").run(userId);
      }
    } catch {
      continue;
    } finally {
      db.close();
    }
  }
}

export default async function globalSetup(): Promise<void> {
  runMigrations();
  ensureTlsCert();
  clearE2eGoals();
}
