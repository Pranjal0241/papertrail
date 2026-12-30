import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Next's file tracing inside this project even if a lockfile exists in a parent folder.
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
