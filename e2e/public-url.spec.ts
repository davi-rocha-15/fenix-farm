// Runs against a real deployment only:
//   PUBLIC_URL=https://fenix.<tailnet>.ts.net \
//   PUBLIC_ADMIN_EMAIL=... PUBLIC_ADMIN_PASSWORD=... \
//   pnpm playwright test e2e/public-url.spec.ts
import { expect, test } from "@playwright/test";

const PUBLIC_URL = process.env.PUBLIC_URL?.replace(/\/$/, "");
const ADMIN_EMAIL = process.env.PUBLIC_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.PUBLIC_ADMIN_PASSWORD;

test.skip(!PUBLIC_URL, "set PUBLIC_URL to run against a deployment");

test("health answers 200 over the public address", async ({ request }) => {
  const response = await request.get(`${PUBLIC_URL}/api/health`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ db: "ok" });
});

test("a protected page sends visitors to the public login, not to localhost", async ({ page }) => {
  await page.goto(`${PUBLIC_URL}/admin`);
  expect(page.url()).toBe(`${PUBLIC_URL}/login?next=%2Fadmin`);
});

test("admin logs in over HTTPS and stays logged in after a reload", async ({ page, context }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, "set PUBLIC_ADMIN_EMAIL and PUBLIC_ADMIN_PASSWORD");

  await page.goto(`${PUBLIC_URL}/login`);
  await page.getByLabel("E-mail").fill(ADMIN_EMAIL!);
  await page.getByLabel("Senha").fill(ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(`${PUBLIC_URL}/admin`);

  const cookies = await context.cookies(PUBLIC_URL!);
  const session = cookies.find((cookie) => cookie.name.endsWith("better-auth.session_token"));
  expect(session, "session cookie").toBeDefined();
  expect(session!.name.startsWith("__Secure-")).toBe(true);
  expect(session).toMatchObject({ secure: true, httpOnly: true });

  await page.reload();
  await expect(page).toHaveURL(`${PUBLIC_URL}/admin`);
  await expect(page.getByRole("heading", { name: "Painel do administrador" })).toBeVisible();
});
