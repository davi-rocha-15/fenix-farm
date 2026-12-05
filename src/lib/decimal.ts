import Decimal from "decimal.js";

// Quantities and costs never touch JavaScript floats: every sum goes through Decimal.
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };

/** BRL amount → integer cents, rounded half-up. Only place where rounding to cents happens. */
export function toCents(value: Decimal.Value): number {
  return new Decimal(value).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/** Decimal → pt-BR text without trailing zeros: 987.630 → "987,63". */
export function formatQty(value: Decimal.Value): string {
  return new Decimal(value).toString().replace(".", ",");
}
