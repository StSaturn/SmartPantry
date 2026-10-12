import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // End-to-end tests build into their own directory so they never disturb a running dev server.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // The magic-link callback URL carries a one-time auth code; keep it out of
  // development request logs.
  logging: { incomingRequests: { ignore: [/^\/auth\/callback/] } },
  transpilePackages: ["@smartpantry/api", "@smartpantry/database"],
};

export default nextConfig;
