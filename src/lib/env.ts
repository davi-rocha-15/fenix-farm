import { z } from "zod";

// A trailing slash would make an origin never match the browser's Origin header.
const stripSlash = (value: string) => value.replace(/\/+$/, "");

const commaList = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => stripSlash(item.trim()))
      .filter((item) => item.length > 0),
  )
  .pipe(z.array(z.url()));

const envSchema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres:// URL"),
  BETTER_AUTH_SECRET: z.string().min(32, "must have at least 32 characters"),
  BETTER_AUTH_URL: z.url().transform(stripSlash),
  TRUSTED_ORIGINS: commaList,
  BACKUP_MARKER_PATH: z.string().min(1).default("/var/lib/fenix/last-backup"),
  TZ: z.string().min(1).default("America/Bahia"),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
