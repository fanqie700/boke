/*
 * @Description: 
 * @Author: didan
 * @Date: 2026-11-30 17:37:38
 * @LastEditTime: 2026-12-01 17:31:44
 * @LastEditors: didan
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false, 
  cacheComponents: true,
  partialPrefetching: true,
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
