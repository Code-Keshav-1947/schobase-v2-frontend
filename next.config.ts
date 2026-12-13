import type { NextConfig } from "next";

const rawUrl = (process.env.BACKEND_URL || "http://localhost:3000")
  .trim()
  .replace(/\/+$/, "");

const backendUrl =
  rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
    ? rawUrl
    : `https://${rawUrl}`;

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendUrl}/api/:path*` },
      { source: "/health", destination: `${backendUrl}/health` },
    ];
  },
};

export default nextConfig;
