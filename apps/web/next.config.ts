import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// Inside the monorepo, pin the root so stray lockfiles in parent folders don't confuse Next.
// Deployed standalone (only apps/web uploaded), there is no monorepo root to pin.
const mono = path.resolve(process.cwd(), "../..");
const inMonorepo = fs.existsSync(path.join(mono, "packages", "core"));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(inMonorepo ? { turbopack: { root: mono }, outputFileTracingRoot: mono } : {}),
};

export default nextConfig;
