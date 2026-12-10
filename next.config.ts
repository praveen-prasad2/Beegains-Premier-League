import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mongodb"],
  experimental: {
    // Player photo uploads go through a server action (resized in the browser first).
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
