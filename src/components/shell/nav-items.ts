import type { Role } from "@/lib/auth/roles";

export type NavItem = { href: string; label: string };

// Each module adds its screens here, inside the area of the role that uses it.
// Every href must start with that role's home (see tests/unit/nav-items.test.ts).
const NAV: Record<Role, NavItem[]> = {
  admin: [{ href: "/admin", label: "Início" }],
  expositor: [{ href: "/expositor", label: "Início" }],
  investidor: [{ href: "/investidor", label: "Início" }],
};

export function navItemsFor(role: Role): NavItem[] {
  return NAV[role];
}
