import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.beforeEach(async ({ page }, testInfo) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.18.1.${(testInfo.line % 200) + 1}` });
});

test("shell greets the user and links only inside their area", async ({ page }) => {
  await login(page, "loja@t.com");
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("link", { name: "Início" })).toHaveAttribute("href", "/expositor");
  for (const href of await nav.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))) {
    expect(href?.startsWith("/expositor")).toBe(true);
  }
  await expect(page.getByRole("banner").getByText("Loja Centro")).toBeVisible();
});

test("signing out returns to login and closes the area", async ({ page }) => {
  await login(page, "admin@t.com");
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
});

test("manifest is served for installation", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ short_name: "Fenix Farm", display: "standalone" });
});
