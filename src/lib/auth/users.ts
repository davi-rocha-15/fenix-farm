import { z } from "zod";
import { auth } from "./server";
import { isRole, ROLES, type Role } from "./roles";

const newUserSchema = z.object({
  email: z.email(),
  password: z.string().min(10, "must have at least 10 characters"),
  name: z.string().trim().min(1, "is required"),
  role: z.enum(ROLES, { error: `must be one of ${ROLES.join(", ")}` }),
});

export type NewUser = { email: string; password: string; name: string; role: Role };

export type SessionUser = { id: string; role: Role; name: string };

/**
 * Creates an account with a role. Server-side only (seed script, future admin
 * screens): there is no public sign-up.
 */
export async function createUserWithRole(input: NewUser): Promise<{ id: string }> {
  const parsed = newUserSchema.safeParse(input);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ");
    throw new Error(`Invalid user: ${problems}`);
  }
  const { email, password, name, role } = parsed.data;
  const { user } = await auth.api.createUser({ body: { email, password, name, role } });
  return { id: user.id };
}

/** The current session, or null. A user whose role is not a known Role gets no session. */
export async function getSession(headers: Headers): Promise<{ user: SessionUser } | null> {
  const result = await auth.api.getSession({ headers });
  if (!result) return null;
  const { id, name, role } = result.user;
  if (!isRole(role)) return null;
  return { user: { id, role, name } };
}

/**
 * Sets a new password for an existing account (forgotten admin password).
 * Server-side only: run through scripts/seed-admin.ts --reset-password.
 * Existing sessions of that user are revoked.
 */
export async function resetPassword(email: string, newPassword: string): Promise<void> {
  const parsed = newUserSchema.shape.password.safeParse(newPassword);
  if (!parsed.success) throw new Error(`Invalid password: must have at least 10 characters`);
  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(email.toLowerCase());
  if (!found) throw new Error(`user not found: ${email}`);
  const hash = await ctx.password.hash(newPassword);
  await ctx.internalAdapter.updatePassword(found.user.id, hash);
  await ctx.internalAdapter.deleteUserSessions(found.user.id);
}
