import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getHealth } from "@/lib/health";

const dir = mkdtempSync(path.join(tmpdir(), "fenix-health-"));
const tmpMissingPath = path.join(dir, "never-written");
const tmp = path.join(dir, "last-backup");
const now = new Date("2026-11-20T12:00:00-03:00");

test("db ok and no backup yet", async () => {
  const h = await getHealth({ markerPath: tmpMissingPath, now });
  expect(h).toEqual({ db: "ok", lastBackupAt: null, backupStale: true });
});

test("backup marker older than 26h is stale", async () => {
  writeFileSync(tmp, "2026-11-19T08:00:00-03:00");
  const h = await getHealth({ markerPath: tmp, now });
  expect(h.backupStale).toBe(true);
});

test("backup marker within 26h is fresh", async () => {
  writeFileSync(tmp, "2026-11-20T03:00:00-03:00");
  const h = await getHealth({ markerPath: tmp, now });
  expect(h.backupStale).toBe(false);
});
