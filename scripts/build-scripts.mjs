// Bundles the operational scripts into self-contained ESM files for the
// production image, which has no dev dependencies, no tsx and no pnpm:
//   dist-scripts/migrate.mjs     — applies drizzle/ migrations (container entrypoint)
//   dist-scripts/seed-admin.mjs  — creates the admin account
// esbuild resolves the "@/..." imports from tsconfig.json paths.
import { build } from "esbuild";

await build({
  entryPoints: {
    migrate: "scripts/migrate.ts",
    "seed-admin": "scripts/seed-admin.ts",
  },
  outdir: "dist-scripts",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  // pg-native is optional; next/headers is imported lazily by Better Auth's
  // Next cookie plugin and only matters inside a Next request.
  external: ["pg-native", "next", "next/*"],
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  logLevel: "warning",
});

console.log("bundled dist-scripts/migrate.mjs and dist-scripts/seed-admin.mjs");
