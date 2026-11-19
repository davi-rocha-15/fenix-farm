import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { env } from "@/lib/env";

// The backup timer runs daily; 26 h leaves room for a late run.
const BACKUP_MAX_AGE_MS = 26 * 60 * 60 * 1000;

export type Health = {
  db: "ok" | "down";
  lastBackupAt: string | null;
  backupStale: boolean;
};

async function checkDb(): Promise<Health["db"]> {
  try {
    await db.execute(sql`select 1`);
    return "ok";
  } catch {
    return "down";
  }
}

async function readBackupMarker(markerPath: string): Promise<Date | null> {
  try {
    const content = (await readFile(markerPath, "utf8")).trim();
    const at = new Date(content);
    return Number.isNaN(at.getTime()) ? null : at;
  } catch {
    return null;
  }
}

export async function getHealth(opts: { markerPath?: string; now?: Date } = {}): Promise<Health> {
  const markerPath = opts.markerPath ?? env.BACKUP_MARKER_PATH;
  const now = opts.now ?? new Date();

  const [dbStatus, lastBackup] = await Promise.all([checkDb(), readBackupMarker(markerPath)]);
  const backupStale = lastBackup === null || now.getTime() - lastBackup.getTime() > BACKUP_MAX_AGE_MS;

  return {
    db: dbStatus,
    lastBackupAt: lastBackup ? lastBackup.toISOString() : null,
    backupStale,
  };
}
