import { eq } from "drizzle-orm";
import { createUserWithRole } from "@/lib/auth/users";
import { db } from "@/lib/db/client";
import { user } from "@/lib/db/schema";
import { resetAuthTables } from "./helpers";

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
