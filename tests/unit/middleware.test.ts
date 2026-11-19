import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

// Behind Tailscale the server sees its internal address (e.g. localhost:3000),
// while the browser is on the public .ts.net origin.
const PUBLIC = "https://fenix.tail1.ts.net";

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_URL", PUBLIC);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("no session cookie redirects to the login on the public origin", () => {
  const response = middleware(new NextRequest("https://localhost:3000/admin/maquinas?x=1"));
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe(`${PUBLIC}/login?next=%2Fadmin%2Fmaquinas%3Fx%3D1`);
});

test("a session cookie lets the request through to the server-side check", () => {
  const request = new NextRequest("https://localhost:3000/admin", {
    headers: { cookie: "__Secure-better-auth.session_token=abc" },
  });
  const response = middleware(request);
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("x-middleware-next")).toBe("1");
});
