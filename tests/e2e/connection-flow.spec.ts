import { expect, test } from "@playwright/test";

const OWNER = { storeName: "E2E Fashion", name: "Owner", email: "owner@e2e.test", password: "owner-pass-123" };

test("admin: EcoMate connection guided flow, masked secrets, reveal on demand", async ({ page, request }) => {
  await request.post("/api/setup", { data: OWNER }).catch(() => {});
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({ timeout: 15000 });

  await page.goto("/admin/connection");
  await expect(page.getByRole("heading", { name: "EcoMate connection" })).toBeVisible();
  // Either guided flow (not connected) or manage view (already connected).
  const generate = page.getByRole("button", { name: "Generate keys", exact: true });
  if (await generate.isVisible().catch(() => false)) {
    await expect(page.getByRole("heading", { name: "Paste these into EcoMate" })).toBeVisible();
    await generate.click();
    await expect(page.getByText("Waiting for EcoMate to register")).toBeVisible({ timeout: 15000 });
  }
  // Secrets masked by default: no long token visible in page text.
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toMatch(/[A-Za-z0-9_-]{40,}/);
  await expect(page.getByLabel("Bridge key hidden")).toBeVisible();
  // Reveal is explicit owner action.
  await page.getByRole("button", { name: "Show Bridge key" }).click();
  await expect(page.getByLabel("Bridge key hidden")).toBeHidden({ timeout: 15000 });
  await page.getByRole("button", { name: "Hide Bridge key" }).click();
  await expect(page.getByLabel("Bridge key hidden")).toBeVisible();
  // Test connection renders per-check results.
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByText("Bridge key + webhook secret")).toBeVisible({ timeout: 20000 });
});
