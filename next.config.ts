import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Pin the tracing root to this project so stray lockfiles in parent
  // directories don't change the layout of .next/standalone.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
