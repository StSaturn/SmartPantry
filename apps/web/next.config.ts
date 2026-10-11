import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@smartpantry/api", "@smartpantry/database"],
};

export default nextConfig;
