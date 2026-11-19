import { auth } from "@/lib/auth/server";
import { createUserWithRole, getSession } from "@/lib/auth/users";
import { resetAuthTables, signIn } from "./helpers";

beforeEach(async () => {
  await resetAuthTables();
  await createUserWithRole({ email: "loja1@x.com", password: "senhaforte123", name: "Loja 1", role: "expositor" });
});

test("public sign-up is disabled", async () => {
  await expect(
    auth.api.signUpEmail({ body: { email: "a@b.com", password: "senhaforte123", name: "A" } }),
  ).rejects.toThrow();
});

test("wrong password returns generic error", async () => {
  await expect(signIn("loja1@x.com", "errada")).rejects.toThrow(/invalid email or password/i);
});

test("unknown email returns the same generic error", async () => {
  await expect(signIn("ninguem@x.com", "senhaforte123")).rejects.toThrow(/invalid email or password/i);
});

test("11th attempt within a minute is rate limited", async () => {
  for (let i = 0; i < 10; i++) {
    // The first 10 attempts are judged on the password, not blocked.
    await expect(signIn("loja1@x.com", "errada")).rejects.toMatchObject({ status: 401 });
  }
  await expect(signIn("loja1@x.com", "errada")).rejects.toMatchObject({ status: 429 });
});

test("the limit is per IP: another address can still log in", async () => {
  for (let i = 0; i < 11; i++) await signIn("loja1@x.com", "errada", "198.51.100.1").catch(() => {});
  await expect(signIn("loja1@x.com", "senhaforte123", "198.51.100.2")).resolves.toBeTruthy();
});

test("session resolves to the user's role", async () => {
  const { setCookie } = await signIn("loja1@x.com", "senhaforte123");
  const cookie = setCookie!.split(";")[0];
  const session = await getSession(new Headers({ cookie }));
  expect(session?.user).toMatchObject({ role: "expositor", name: "Loja 1" });
});

test("no cookie means no session", async () => {
  expect(await getSession(new Headers())).toBeNull();
});
