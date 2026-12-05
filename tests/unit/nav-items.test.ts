import { homeFor } from "@/lib/auth/access";
import { ROLES } from "@/lib/auth/roles";
import { navItemsFor } from "@/components/shell/nav-items";

test("each role only gets links inside its own area", () => {
  for (const role of ROLES) {
    for (const item of navItemsFor(role)) expect(item.href.startsWith(homeFor(role))).toBe(true);
  }
});

test("admin starts with Início", () => {
  expect(navItemsFor("admin")[0]).toEqual({ href: "/admin", label: "Início" });
});

test("every role has at least its home link", () => {
  for (const role of ROLES) expect(navItemsFor(role)[0]?.href).toBe(homeFor(role));
});
