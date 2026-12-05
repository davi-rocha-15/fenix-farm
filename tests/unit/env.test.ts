import { parseEnv } from "@/lib/env";

const base = {
  DATABASE_URL: "postgres://fenix:fenix@localhost:5433/fenix",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  TRUSTED_ORIGINS: "http://localhost:3000",
  BACKUP_MARKER_PATH: "/var/lib/fenix/last-backup",
};

test("splits TRUSTED_ORIGINS by comma", () => {
  const e = parseEnv({ ...base, TRUSTED_ORIGINS: "http://localhost:3000,https://fenix.tail1.ts.net" });
  expect(e.TRUSTED_ORIGINS).toEqual(["http://localhost:3000", "https://fenix.tail1.ts.net"]);
});

test("rejects short secret", () => {
  expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: "abc" })).toThrow(/BETTER_AUTH_SECRET/);
});

test("defaults TZ to America/Bahia", () => {
  expect(parseEnv(base).TZ).toBe("America/Bahia");
});

test("strips trailing slash from TRUSTED_ORIGINS and BETTER_AUTH_URL", () => {
  const e = parseEnv({
    ...base,
    TRUSTED_ORIGINS: "https://fenix.tail1.ts.net/, http://localhost:3000/",
    BETTER_AUTH_URL: "https://fenix.tail1.ts.net/",
  });
  expect(e.TRUSTED_ORIGINS).toEqual(["https://fenix.tail1.ts.net", "http://localhost:3000"]);
  expect(e.BETTER_AUTH_URL).toBe("https://fenix.tail1.ts.net");
});
