import { DuplicateCodeError } from "@/modules/inventory/errors";

/** Maps a unique violation (Postgres 23505, possibly wrapped by Drizzle) to DuplicateCodeError. */
export async function mapUnique<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") throw new DuplicateCodeError();
    throw error;
  }
}
