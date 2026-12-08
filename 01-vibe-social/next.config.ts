import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The whole app is per-user & realtime, so we render dynamically (no Cache Components / PPR).
  devIndicators: false,
  serverExternalPackages: ["better-sqlite3", "sharp"],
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
