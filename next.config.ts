/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 17:37:38
 * @LastEditTime: 2026-12-03 19:07:30
 * @LastEditors: didan
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "@codesandbox/sandpack-react"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;