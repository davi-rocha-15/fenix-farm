import { existsSync } from "node:fs";
import path from "node:path";
import manifest from "@/app/manifest";

const m = manifest();

test("installs as a standalone app named Fenix", () => {
  expect(m).toMatchObject({
    name: "Fenix 3D — Farm",
    short_name: "Fenix Farm",
    display: "standalone",
    start_url: "/",
    lang: "pt-BR",
  });
});

test("declares 192 and 512 icons that exist in public/", () => {
  const sizes = m.icons?.map((icon) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of m.icons ?? []) {
    expect(existsSync(path.join("public", icon.src))).toBe(true);
  }
});

test("apple touch icon exists", () => {
  expect(existsSync("public/icons/apple-touch-icon.png")).toBe(true);
});
