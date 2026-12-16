import { expect, test } from "@playwright/test";

test("manual statement persists, corrections replay, export and deletion work", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Where your day goes." })).toBeVisible();
  await page.getByLabel("Statement date").fill("2026-01-12");
  await page.getByRole("button", { name: "+ Quick log" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Start").fill("09:00");
  await dialog.getByLabel("End").fill("10:00");
  await dialog.getByLabel("Category").selectOption({ label: "Learning" });
  await dialog.getByRole("button", { name: "Save time" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".hero-number")).toContainText("1h 0m");
  await page.reload();
  await page.getByLabel("Statement date").fill("2026-01-12");
  await expect(page.locator(".hero-number")).toContainText("1h 0m");
  const learning = page
    .locator(".timeline-row")
    .filter({ has: page.locator("strong", { hasText: /^Learning$/ }) });
  await learning.getByRole("button", { name: /^Review/ }).click();
  await learning.getByLabel("Category").selectOption({ label: "Rest" });
  await learning.getByRole("button", { name: "Save correction" }).click();
  await expect(page.locator(".timeline-detail strong", { hasText: /^Rest$/ })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath("statement.png"), fullPage: true });
  await page.reload();
  await page.getByLabel("Statement date").fill("2026-01-12");
  await expect(page.locator(".timeline-detail strong", { hasText: /^Rest$/ })).toBeVisible();
  await page.getByRole("button", { name: "Privacy", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON backup" }).click();
  expect((await downloaded).suggestedFilename()).toBe("timeprint-backup.json");
  await page.getByRole("button", { name: "Delete local data" }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await page.reload();
  await page.getByLabel("Statement date").fill("2026-01-12");
  await expect(page.locator(".hero-number")).toContainText("0h 0m");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("invalid interval stays editable and modal supports escape", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Statement date").fill("2026-01-12");
  await page.getByRole("button", { name: "+ Quick log" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Start").fill("10:00");
  await dialog.getByLabel("End").fill("09:00");
  await dialog.getByRole("button", { name: "Save time" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Invalid interval");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button", { name: "+ Quick log" })).toBeFocused();
});
