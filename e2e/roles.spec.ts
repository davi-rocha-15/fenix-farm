import { expect, test } from "@playwright/test";
import { fillLogin, login } from "./helpers";

// A distinct client IP per test, so the per-IP login limit of one test
// never leaks into another (Next keeps a client-sent x-forwarded-for).
test.beforeEach(async ({ page }, testInfo) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.18.0.${testInfo.workerIndex * 50 + testInfo.line % 50 + 1}` });
});

test("expositor typing /admin lands on /expositor and sees no admin content", async ({ page }) => {
  await login(page, "loja@t.com");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/expositor$/);
  await expect(page.getByText("Painel do administrador")).toHaveCount(0);
});

test("investidor typing /expositor lands on /investidor", async ({ page }) => {
  await login(page, "inv@t.com");
  await page.goto("/expositor");
  await expect(page).toHaveURL(/\/investidor$/);
  await expect(page.getByText("Área do expositor")).toHaveCount(0);
});

test("wrong password shows generic message", async ({ page }) => {
  await page.goto("/login");
  await fillLogin(page, "loja@t.com", "errada-errada");
  await expect(page.getByText("E-mail ou senha inválidos")).toBeVisible();
});

test("each role lands on its home after login", async ({ page }) => {
  const cases = [
    ["admin@t.com", /\/admin$/, "Painel do administrador"],
    ["inv@t.com", /\/investidor$/, "Área do investidor"],
    ["loja@t.com", /\/expositor$/, "Área do expositor"],
  ] as const;
  for (const [email, url, title] of cases) {
    await page.context().clearCookies();
    await login(page, email);
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.goto("/");
    await expect(page).toHaveURL(url);
  }
});

test("visitor without session typing /admin is sent to login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByText("Painel do administrador")).toHaveCount(0);
});

test("visitor at / is sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

test("after 10 wrong attempts the 11th says to wait", async ({ page }) => {
  await page.goto("/login");
  for (let i = 0; i < 10; i++) {
    await fillLogin(page, "loja@t.com", "errada-errada");
    await expect(page.getByText("E-mail ou senha inválidos")).toBeVisible();
  }
  await fillLogin(page, "loja@t.com", "errada-errada");
  await expect(page.getByText("Muitas tentativas. Aguarde um minuto.")).toBeVisible();
});
