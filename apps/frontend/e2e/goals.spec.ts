import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, expect } from "./fixtures";
import { clearE2eGoals } from "./global-setup";

function makeGoalDue(title: string): void {
  const d1Dir = path.resolve(
    import.meta.dirname,
    "../.cloudflare/state/v3/d1/miniflare-D1DatabaseObject",
  );
  if (!existsSync(d1Dir)) {
    throw new Error("local D1 persist directory not found");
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
      if (tables.includes("goals")) {
        const row = db
          .prepare("SELECT id FROM goals WHERE title = ? AND status = 'active'")
          .get(title);
        if (row) {
          db.prepare("UPDATE goals SET end_date = ? WHERE id = ?").run(
            Date.now() - 24 * 60 * 60 * 1000,
            row.id,
          );
          return;
        }
      }
    } catch {
      continue;
    } finally {
      db.close();
    }
  }
  throw new Error(`active goal not found: ${title}`);
}

async function createGoal(page: import("@playwright/test").Page, title: string): Promise<void> {
  await page.getByRole("button", { name: "New goal" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByRole("combobox", { name: "Duration" }).click();
  await page.getByRole("option", { name: "3 months" }).click();
  await dialog.getByRole("button", { name: "Create goal" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(title)).toBeVisible();
}

test.beforeEach(() => {
  clearE2eGoals();
});

test("opens the task kebab menu by touch after page load", async ({ signedInPage: page }) => {
  await createGoal(page, "Touch test goal");
  await page.getByRole("button", { name: "Add task" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Touch task");
  await dialog.getByRole("combobox", { name: "Cadence" }).click();
  await page.getByRole("option", { name: "Weekly" }).click();
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toBeHidden();

  // Tap the kebab menu immediately (no prior dialog open/close cycle)
  const kebab = page.getByRole("button", { name: "Task actions for Touch task" });
  await kebab.tap();
  await expect(page.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  await page.keyboard.press("Escape");
});

test("tracks a goal, closes it, and continues another", async ({ signedInPage: page }) => {
  await expect(page.getByText("No goals yet")).toBeVisible();

  await createGoal(page, "Run a marathon");
  await expect(page.getByText("3 months left")).toBeVisible();

  await page.getByRole("button", { name: "Add task" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Run");
  await dialog.getByRole("combobox", { name: "Cadence" }).click();
  await page.getByRole("option", { name: "Weekly" }).click();
  await expect(dialog.getByText("3x / week")).toBeVisible();
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("3x / week")).toBeVisible();
  await expect(page.getByText("0/3")).toBeVisible();

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("1/3")).toBeVisible();
  await expect(page.getByRole("button", { name: "Done" })).toBeEnabled();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("2/3")).toBeVisible();
  await expect(page.getByRole("button", { name: "Done" })).toBeEnabled();

  await page.getByRole("button", { name: "Undo completion" }).click();
  await expect(page.getByText("1/3")).toBeVisible();

  await page.getByRole("button", { name: "Task actions for Run" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  dialog = page.getByRole("dialog");
  const slider = dialog.getByRole("slider");
  await slider.focus();
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  await expect(dialog.getByText("5x / week")).toBeVisible();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("5x / week")).toBeVisible();
  await expect(page.getByText("1/5")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("2/5")).toBeVisible();
  await expect(page.getByRole("button", { name: "Done" })).toBeEnabled();

  await page.getByRole("button", { name: "Goal actions for Run a marathon" }).click();
  await page.getByRole("menuitem", { name: "Review" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Run a marathon")).toBeVisible();
  await dialog.getByRole("button", { name: "Close goal" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole("heading", { name: "Accomplished" })).toBeVisible();
  const accomplishedSection = page.locator("section", { hasText: "Accomplished" });
  await expect(accomplishedSection.getByText("Run a marathon")).toBeVisible();

  await createGoal(page, "Second goal");
  makeGoalDue("Second goal");
  await page.reload();
  await page.locator('[data-hydrated="true"]').waitFor();
  await expect(page.getByText("Time to review")).toBeVisible();

  await page.getByRole("button", { name: "Review" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Second goal")).toBeVisible();
  await dialog.getByRole("combobox", { name: "Continue duration" }).click();
  await page.getByRole("option", { name: "2 months" }).click();
  await expect(dialog.getByRole("combobox", { name: "Continue duration" })).toHaveText("2 months");
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("Time to review")).toBeHidden();
  await expect(page.getByText("2 months left")).toBeVisible();
});
