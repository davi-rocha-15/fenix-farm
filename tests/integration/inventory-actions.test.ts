import { sql } from "drizzle-orm";
import { vi } from "vitest";
import { db } from "@/lib/db/client";
import { createUserWithRole } from "@/lib/auth/users";
import { signIn } from "./helpers";
import { resetAllWithAdmin } from "./inventory-helpers";

// Server actions read the session from next/headers; here it carries a real login cookie.
let cookie = "";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("server-only", () => ({}));

const { createMaterialAction, registerPurchaseAction, registerMaterialOutAction } = await import("@/modules/catalog/actions");
const { createSpoolsAction } = await import("@/modules/inventory/actions");

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

async function loginAs(email: string, ip: string) {
  const { setCookie } = await signIn(email, "senhaforte123", ip);
  cookie = (setCookie ?? "").split(",").map((c) => c.split(";")[0].trim()).join("; ");
}

async function countMovements() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from stock_movement`)).rows as { n: number }[];
  return n;
}

let boxId: string;

beforeEach(async () => {
  await resetAllWithAdmin(); // davi@fenix.test, admin
  await createUserWithRole({ email: "loja@fenix.test", password: "senhaforte123", name: "Loja", role: "expositor" });
  await loginAs("davi@fenix.test", "198.51.100.1");
  const r = await createMaterialAction(null, form({ sku: "CX-P", name: "Caixa P", kind: "packaging", unit: "un" }));
  expect(r).toMatchObject({ ok: true });
  boxId = (r as { ok: true; id: string }).id;
});

test("non-admin cannot call inventory actions", async () => {
  await loginAs("loja@fenix.test", "198.51.100.2");
  const r = await registerPurchaseAction(null, form({ materialId: boxId, quantity: "10", total: "50,00" }));
  expect(r).toEqual({ ok: false, error: "Acesso negado" });
  expect(await createSpoolsAction(null, form({ materialId: boxId, count: "1", costEach: "89,90" }))).toEqual({
    ok: false,
    error: "Acesso negado",
  });
  expect(await countMovements()).toBe(0);
});

test("logged-out visitor cannot call actions", async () => {
  cookie = "";
  expect(await registerPurchaseAction(null, form({ materialId: boxId, quantity: "10", total: "50" }))).toEqual({
    ok: false,
    error: "Acesso negado",
  });
});

test("admin purchase and domain errors come back in pt-BR", async () => {
  expect(await registerPurchaseAction(null, form({ materialId: boxId, quantity: "10", total: "50,00" }))).toMatchObject({ ok: true });
  expect(await registerMaterialOutAction(null, form({ materialId: boxId, quantity: "11", reason: "consumption" }))).toEqual({
    ok: false,
    error: "Estoque insuficiente: disponível 10 un, solicitado 11 un",
  });
  expect(await createMaterialAction(null, form({ sku: "cx-p", name: "Outra", kind: "packaging", unit: "un" }))).toEqual({
    ok: false,
    error: "Já existe um item com este código",
  });
  expect(await countMovements()).toBe(1);
});
