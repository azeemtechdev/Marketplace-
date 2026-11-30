import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages depend on who is signed in, so they are rendered per request.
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
