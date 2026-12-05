import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { DomainError, NotFoundError } from "@/modules/inventory/errors";
import { mapUnique } from "./db-errors";
import { product } from "./schema";
import { firstIssue, productInput, type ProductInput } from "./validation";

function parse(input: ProductInput) {
  const parsed = productInput.safeParse(input);
  if (!parsed.success) throw new DomainError(firstIssue(parsed.error));
  return parsed.data;
}

export async function createProduct(input: ProductInput): Promise<{ id: string }> {
  const [row] = await mapUnique(db.insert(product).values(parse(input)).returning({ id: product.id }));
  return row;
}

export async function updateProduct(id: string, input: ProductInput): Promise<void> {
  await getProduct(id);
  await mapUnique(db.update(product).set(parse(input)).where(eq(product.id, id)));
}

export async function deactivateProduct(id: string): Promise<void> {
  await db.update(product).set({ active: false }).where(eq(product.id, id));
}

export async function reactivateProduct(id: string): Promise<void> {
  await db.update(product).set({ active: true }).where(eq(product.id, id));
}

export async function getProduct(id: string) {
  const row = await db.query.product.findFirst({ where: eq(product.id, id) });
  if (!row) throw new NotFoundError("Produto");
  return row;
}

export async function listProducts(filter: { includeInactive?: boolean } = {}) {
  return db.query.product.findMany({
    where: and(filter.includeInactive ? undefined : eq(product.active, true)),
    orderBy: (p, { asc }) => [asc(p.name)],
  });
}
