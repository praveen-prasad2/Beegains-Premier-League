import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The demo site (npm run demo:site) builds into its own folder, so it can run beside `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mongodb"],
  experimental: {
    // Player photo uploads go through a server action (resized in the browser first).
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
