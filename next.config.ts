import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const extraDevOrigins =
  process.env.ALLOWED_DEV_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean) ?? [];

/** 只有 `npm run build:cap` 會設為 1 → 輸出靜態 `out/` 給 Capacitor */
const capacitorStaticExport = process.env.CAPACITOR_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(capacitorStaticExport
    ? {
        output: "export",
        images: { unoptimized: true },
        trailingSlash: true,
      }
    : {}),
  experimental: {
    agentUpgrade: "security",
  },
  /** Dev: avoid Strict Mode double `useEffect` (production does not do this). */
  reactStrictMode: false,
  /** Auth proxy and workspace routes require a Node server (`next start`). */
  cacheComponents: false,
  partialPrefetching: false,
  /** LAN dev: use the host/port printed by `npm run dev`; hostname must be allowed or JS never loads. */
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "192.168.*.*",
    "10.*.*.*",
    ...extraDevOrigins,
  ],
  turbopack: {
    root: projectRoot,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

if (!capacitorStaticExport) {
  initOpenNextCloudflareForDev();
}
