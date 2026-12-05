import "server-only";
import { headers } from "next/headers";
import { DomainError } from "@/modules/inventory/errors";
import { getSession, type SessionUser } from "./users";

export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/**
 * Wraps a server action body: refuses anyone but an admin (checked on the
 * server for every call, not only by hiding the screen) and turns domain
 * errors into their pt-BR message.
 */
export async function runAdmin<T extends object>(fn: (user: SessionUser) => Promise<T>): Promise<ActionResult<T>> {
  const session = await getSession(await headers()).catch(() => null);
  if (!session || session.user.role !== "admin") return { ok: false, error: "Acesso negado" };
  try {
    return { ok: true, ...(await fn(session.user)) };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message };
    console.error("[action] unexpected error", error);
    return { ok: false, error: "Erro inesperado. Tente de novo." };
  }
}
