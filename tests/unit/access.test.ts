import { authorize, homeFor, postLoginPath } from "@/lib/auth/access";

test("no session goes to login", () => {
  expect(authorize(null, "admin")).toEqual({ ok: false, redirectTo: "/login" });
});

test.each([
  ["expositor", "admin", "/expositor"],
  ["investidor", "admin", "/investidor"],
  ["investidor", "expositor", "/investidor"],
  ["expositor", "investidor", "/expositor"],
] as const)("%s entering %s is sent home", (role, area, home) => {
  expect(authorize({ user: { role } }, area)).toEqual({ ok: false, redirectTo: home });
});

test("admin can only use admin area", () => {
  expect(authorize({ user: { role: "admin" } }, "admin")).toEqual({ ok: true });
  expect(authorize({ user: { role: "admin" } }, "investidor")).toEqual({ ok: false, redirectTo: "/admin" });
});

test("each role's home is its own area", () => {
  expect(homeFor("admin")).toBe("/admin");
  expect(homeFor("expositor")).toBe("/expositor");
  expect(homeFor("investidor")).toBe("/investidor");
});

describe("postLoginPath", () => {
  test("goes home when there is no next", () => {
    expect(postLoginPath("investidor", null)).toBe("/investidor");
  });
  test("follows next inside the user's own area", () => {
    expect(postLoginPath("admin", "/admin/maquinas?x=1")).toBe("/admin/maquinas?x=1");
    expect(postLoginPath("admin", "/admin")).toBe("/admin");
  });
  test.each([
    ["another role's area", "/admin"],
    ["a look-alike prefix", "/expositorx"],
    ["an external URL", "https://evil.example/expositor"],
    ["a protocol-relative URL", "//evil.example/expositor"],
    ["a backslash trick", "/expositor\\..\\admin"],
  ])("ignores %s", (_label, next) => {
    expect(postLoginPath("expositor", next)).toBe("/expositor");
  });
});
