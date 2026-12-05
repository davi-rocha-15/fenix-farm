import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { env } from "@/lib/env";
import type { Role } from "./roles";

// Only the admin manages users; expositor and investidor get no admin permissions.
const ac = createAccessControl(defaultStatements);
const roles = {
  admin: ac.newRole({ ...adminAc.statements }),
  expositor: ac.newRole({}),
  investidor: ac.newRole({}),
} satisfies Record<Role, unknown>;

const LOGIN_WINDOW_SECONDS = 60;
const LOGIN_MAX_ATTEMPTS = 10;

export const auth = betterAuth({
  appName: "Fenix 3D — Farm",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.TRUSTED_ORIGINS,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
  },
  rateLimit: {
    enabled: true,
    window: LOGIN_WINDOW_SECONDS,
    max: LOGIN_MAX_ATTEMPTS,
    // Stored in Postgres so a restart does not reset the counters.
    storage: "database",
    // Better Auth's built-in sign-in rule (3 per 10 s) would win otherwise.
    customRules: {
      "/sign-in/email": { window: LOGIN_WINDOW_SECONDS, max: LOGIN_MAX_ATTEMPTS },
    },
  },
  advanced: {
    useSecureCookies: env.BETTER_AUTH_URL.startsWith("https"),
  },
  plugins: [
    admin({
      ac,
      roles,
      adminRoles: ["admin"],
      defaultRole: "investidor" satisfies Role,
    }),
    nextCookies(),
  ],
});

export type Auth = typeof auth;
