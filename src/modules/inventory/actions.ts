"use server";

import { revalidatePath } from "next/cache";
import { runAdmin } from "@/lib/auth/admin-action";
import { integer, moneyCents, quantity, text } from "@/lib/form-data";
import { DomainError } from "./errors";
import { withTx } from "./ledger";
import { createLot } from "./lots";
import { LOCATION_READY_STOCK_ID } from "./seed-locations";
import { consumeFromSpool, createSpools, setRemainingByWeighing, setSpoolStatus } from "./spools";

type Prev = unknown;

function refresh() {
  revalidatePath("/admin", "layout");
}

export async function createSpoolsAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    const created = await createSpools({
      materialId: text(form, "materialId"),
      count: integer(form, "count", "Quantidade de rolos"),
      costCentsEach: moneyCents(form, "costEach", "Custo por rolo"),
      userId: user.id,
    });
    refresh();
    const ids = created.map((s) => s.id).join(",");
    return { created, redirectTo: created.length === 1 ? `/admin/rolos/${created[0].id}` : `/admin/rolos?novos=${ids}` };
  });
}

export async function weighSpoolAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    const r = await setRemainingByWeighing({
      spoolId: text(form, "spoolId"),
      grossGrams: quantity(form, "grossGrams", "Peso na balança"),
      userId: user.id,
    });
    refresh();
    return { message: `Restante atualizado para ${r.remainingGrams.toString().replace(".", ",")} g` };
  });
}

export async function consumeSpoolAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    const grams = quantity(form, "grams", "Gramas");
    const r = await withTx((tx) => consumeFromSpool(tx, { spoolId: text(form, "spoolId"), grams, userId: user.id }));
    refresh();
    return { message: `Baixa registrada. Restam ${r.remainingGrams.toString().replace(".", ",")} g` };
  });
}

export async function discardSpoolAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    await setSpoolStatus(text(form, "spoolId"), "discarded", user.id);
    refresh();
    return { message: "Rolo descartado" };
  });
}

/** Manual entry of finished product (before production module exists, or for corrections). */
export async function addProductStockAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    const unitCostCents = text(form, "unitCost") ? moneyCents(form, "unitCost", "Custo unitário") : 0;
    const qty = quantity(form, "quantity", "Quantidade");
    if (!/^\d+$/.test(qty)) throw new DomainError("Produto entra em unidades inteiras");
    await withTx((tx) =>
      createLot(tx, {
        productId: text(form, "productId"),
        quantity: qty,
        unitCost: unitCostCents / 100,
        source: "manual",
        toLocationId: LOCATION_READY_STOCK_ID,
        userId: user.id,
      }),
    );
    refresh();
    return { message: "Entrada registrada em Pronta-entrega" };
  });
}
