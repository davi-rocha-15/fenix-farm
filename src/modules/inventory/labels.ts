import { Decimal } from "@/lib/decimal";
import type { MovementReason, SpoolStatus } from "./schema";

export const REASON_LABELS: Record<MovementReason, string> = {
  purchase: "Compra",
  consumption: "Consumo",
  production: "Produção",
  sale: "Venda",
  consignment_out: "Saída p/ consignação",
  consignment_return: "Retorno de consignação",
  adjustment_in: "Ajuste (entrada)",
  adjustment_out: "Ajuste (saída)",
  loss: "Perda",
  transfer: "Transferência",
};

export const SPOOL_STATUS_LABELS: Record<SpoolStatus, string> = {
  sealed: "Lacrado",
  open: "Aberto",
  loaded: "Na máquina",
  empty: "Vazio",
  discarded: "Descartado",
};

export const UNIT_LABELS: Record<string, string> = { g: "g", un: "un", ml: "ml", m: "m" };

const qtyFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bahia" });

/** 1234.5 → "1.234,5". Display only; never parse this back. */
export function fmtQty(value: Decimal.Value): string {
  return qtyFormat.format(new Decimal(value).toNumber());
}

export function fmtBRL(cents: number): string {
  return brl.format(cents / 100);
}

export function fmtUnitCost(value: Decimal.Value, unit: string): string {
  const v = new Decimal(value);
  const digits = v.lt(1) && !v.isZero() ? 4 : 2;
  return `${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v.toNumber())}/${unit}`;
}

export function fmtDateTime(d: Date): string {
  return dateTime.format(d);
}
