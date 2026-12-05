"use server";

import { revalidatePath } from "next/cache";
import { runAdmin } from "@/lib/auth/admin-action";
import { moneyCents, quantity, text } from "@/lib/form-data";
import { DomainError } from "@/modules/inventory/errors";
import {
  createMaterial, deactivateMaterial, reactivateMaterial, registerMaterialOut, registerPurchase, updateMaterial,
} from "./materials";
import { createProduct, deactivateProduct, reactivateProduct, updateProduct } from "./products";
import type { MaterialInput } from "./validation";

type Prev = unknown;

function materialFields(form: FormData): MaterialInput {
  return {
    sku: text(form, "sku"),
    name: text(form, "name"),
    kind: text(form, "kind") as MaterialInput["kind"],
    unit: (text(form, "unit") || undefined) as MaterialInput["unit"],
    minQuantity: text(form, "minQuantity"),
    filamentType: text(form, "filamentType"),
    colorName: text(form, "colorName"),
    colorHex: text(form, "colorHex"),
    brand: text(form, "brand"),
    spoolNetGrams: text(form, "spoolNetGrams"),
    emptySpoolGrams: text(form, "emptySpoolGrams"),
  };
}

function productFields(form: FormData) {
  return {
    sku: text(form, "sku"),
    name: text(form, "name"),
    description: text(form, "description"),
    category: text(form, "category"),
  };
}

function refresh() {
  revalidatePath("/admin", "layout");
}

export async function createMaterialAction(_: Prev, form: FormData) {
  return runAdmin(async () => {
    const { id } = await createMaterial(materialFields(form));
    refresh();
    return { id, redirectTo: `/admin/insumos/${id}` };
  });
}

export async function updateMaterialAction(_: Prev, form: FormData) {
  return runAdmin(async () => {
    await updateMaterial(text(form, "id"), materialFields(form));
    refresh();
    return { message: "Alterações salvas" };
  });
}

export async function setMaterialActiveAction(_: Prev, form: FormData) {
  return runAdmin(async () => {
    const id = text(form, "id");
    if (text(form, "active") === "true") await reactivateMaterial(id);
    else await deactivateMaterial(id);
    refresh();
    return {};
  });
}

export async function registerPurchaseAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    await registerPurchase({
      materialId: text(form, "materialId"),
      quantity: quantity(form, "quantity", "Quantidade"),
      totalCents: moneyCents(form, "total", "Valor total"),
      supplier: text(form, "supplier") || undefined,
      userId: user.id,
    });
    refresh();
    return { message: "Compra registrada" };
  });
}

const OUT_REASONS = ["consumption", "loss", "adjustment_out"] as const;

export async function registerMaterialOutAction(_: Prev, form: FormData) {
  return runAdmin(async (user) => {
    const reason = text(form, "reason") as (typeof OUT_REASONS)[number];
    if (!OUT_REASONS.includes(reason)) throw new DomainError("Motivo inválido");
    await registerMaterialOut({
      materialId: text(form, "materialId"),
      quantity: quantity(form, "quantity", "Quantidade"),
      reason,
      note: text(form, "note") || undefined,
      userId: user.id,
    });
    refresh();
    return { message: "Baixa registrada" };
  });
}

export async function createProductAction(_: Prev, form: FormData) {
  return runAdmin(async () => {
    const { id } = await createProduct(productFields(form));
    refresh();
    return { id, redirectTo: `/admin/produtos/${id}` };
  });
}

export async function updateProductAction(_: Prev, form: FormData) {
  return runAdmin(async () => {
    await updateProduct(text(form, "id"), productFields(form));
    refresh();
    return { message: "Alterações salvas" };
  });
}

export async function setProductActiveAction(_: Prev, form: FormData) {
  return runAdmin(async () => {
    const id = text(form, "id");
    if (text(form, "active") === "true") await reactivateProduct(id);
    else await deactivateProduct(id);
    refresh();
    return {};
  });
}
