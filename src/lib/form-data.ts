import { Decimal } from "@/lib/decimal";
import { DomainError } from "@/modules/inventory/errors";

export function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** "12,5" or "12.5" → "12.5"; empty → error with the field label. */
export function quantity(form: FormData, key: string, label: string): string {
  const raw = text(form, key).replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(raw) || new Decimal(raw).lte(0)) throw new DomainError(`${label}: informe um número maior que zero`);
  return raw;
}

/** "R$ 1.234,56", "1234,56", "1234.56", "89,9" → cents. */
export function moneyCents(form: FormData, key: string, label: string): number {
  let raw = text(form, key).replace(/R\$|\s/g, "");
  if (raw.includes(",")) raw = raw.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) throw new DomainError(`${label}: valor inválido`);
  return new Decimal(raw).mul(100).toNumber();
}

export function integer(form: FormData, key: string, label: string): number {
  const raw = text(form, key);
  if (!/^\d+$/.test(raw)) throw new DomainError(`${label}: número inteiro inválido`);
  return Number(raw);
}
