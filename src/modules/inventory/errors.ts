import { formatQty } from "@/lib/decimal";
import type Decimal from "decimal.js";

/** Domain errors carry a pt-BR message that the screens show as-is. */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InsufficientStockError extends DomainError {
  constructor(
    readonly available: Decimal,
    readonly requested: Decimal,
    readonly unit: string,
  ) {
    super(`Estoque insuficiente: disponível ${formatQty(available)} ${unit}, solicitado ${formatQty(requested)} ${unit}`);
  }
}

export class DuplicateCodeError extends DomainError {
  constructor() {
    super("Já existe um item com este código");
  }
}

export class NotFoundError extends DomainError {
  constructor(what: string) {
    super(`${what} não encontrado`);
  }
}
