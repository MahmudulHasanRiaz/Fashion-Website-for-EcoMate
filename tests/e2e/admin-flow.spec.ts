import { expect, test } from "@playwright/test";

const OWNER = { storeName: "E2E Fashion", name: "Owner", email: "owner@e2e.test", password: "owner-pass-123" };

test("admin: login -> create product -> storefront -> order -> status -> invoice", async ({ page, request }) => {
  await request.post("/api/setup", { data: OWNER }).catch(() => {});
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({ timeout: 15000 });

  await page.goto("/admin/products/new");
  await page.getByLabel("Name", { exact: true }).fill("E2E Test Kurti");
  await page.getByLabel("SKU").fill("E2E-KURTI-1");
  await page.getByLabel(/Price/).first().fill("1250");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByText("E2E Test Kurti").first()).toBeVisible({ timeout: 15000 });

  await page.goto("/shop?q=E2E");
  await expect(page.getByText("E2E Test Kurti").first().first()).toBeVisible();
  await page.getByRole("link", { name: /E2E Test Kurti/ }).first().click();
  await page.getByRole("button", { name: /Add to bag/ }).click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.getByLabel("Name").fill("E2E Buyer");
  await page.getByLabel("Mobile number").fill("01912345678");
  await page.getByLabel(/District/).selectOption("Dhaka");
  await page.getByLabel(/Full address/).fill("House 1, Mirpur, Dhaka");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("heading", { name: /Thank you/ })).toBeVisible({ timeout: 15000 });
  const number = (await page.locator("text=/[0-9]{6}-[0-9]{4,}/").first().textContent())?.match(/[0-9]{6}-[0-9]{4,}/)?.[0];
  expect(number).toBeTruthy();

  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByText("E2E Buyer")).toBeVisible();
  await page.locator("select[name=status]").selectOption("confirmed");
  await page.getByRole("button", { name: "Update status" }).click();
  await expect(page.locator("select[name=status]")).toHaveValue("confirmed", { timeout: 15000 });

  await page.goto(`/admin/orders/${number}/invoice`);
  await expect(page.getByText("Invoice")).toBeVisible();
  await expect(page.getByText("E2E Test Kurti").first()).toBeVisible();
});
