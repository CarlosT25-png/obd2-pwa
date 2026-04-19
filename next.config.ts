import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /** Allow HMR when opening the dev server by LAN IP (e.g. phone on same Wi‑Fi). */
  allowedDevOrigins: ["192.168.0.154"],
};

export default nextConfig;
