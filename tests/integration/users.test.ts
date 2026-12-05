import { eq } from "drizzle-orm";
import { createUserWithRole, resetPassword } from "@/lib/auth/users";
import { db } from "@/lib/db/client";
import { user } from "@/lib/db/schema";
import { resetAuthTables, signIn } from "./helpers";

const valid = { email: "inv1@x.com", password: "senhaforte123", name: "Investidor 1", role: "investidor" as const };

beforeEach(async () => {
  await resetAuthTables();
});

test("creates user with given role", async () => {
  const { id } = await createUserWithRole({ email: "loja1@x.com", password: "senhaforte123", name: "Loja 1", role: "expositor" });
  const row = await db.query.user.findFirst({ where: eq(user.id, id) });
  expect(row?.role).toBe("expositor");
});

test("rejects unknown role", async () => {
  await expect(createUserWithRole({ ...valid, role: "operador" as any })).rejects.toThrow(/role/);
});

test("rejects duplicate email", async () => {
  await createUserWithRole(valid);
  await expect(createUserWithRole(valid)).rejects.toThrow();
});

test("rejects password shorter than 10 characters", async () => {
  await expect(createUserWithRole({ ...valid, password: "curta123" })).rejects.toThrow(/password/);
});

test("resets a forgotten password", async () => {
  await createUserWithRole({ ...valid, email: "davi@x.com", role: "admin" });
  await resetPassword("davi@x.com", "outrasenha456");
  await expect(signIn("davi@x.com", "senhaforte123", "203.0.113.50")).rejects.toThrow();
  await expect(signIn("davi@x.com", "outrasenha456", "203.0.113.51")).resolves.toBeTruthy();
});

test("reset rejects unknown email and short password", async () => {
  await expect(resetPassword("ninguem@x.com", "outrasenha456")).rejects.toThrow(/not found/);
  await createUserWithRole({ ...valid, email: "davi@x.com", role: "admin" });
  await expect(resetPassword("davi@x.com", "curta")).rejects.toThrow(/password/);
});
