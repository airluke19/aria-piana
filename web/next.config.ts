import type { NextConfig } from "next";

// Niente redirect HTTPS, HSTS o host fissi: l'app si usa in LAN via HTTP.
// STATIC=1: esportazione per GitHub Pages, sotto /aria-piana.
const pages = process.env.STATIC === "1";
const base = pages ? "/aria-piana" : "";

const config: NextConfig = {
  output: pages ? "export" : "standalone",
  basePath: base,
  trailingSlash: pages,
  env: { NEXT_PUBLIC_STATIC: pages ? "1" : "", NEXT_PUBLIC_BASE: base },
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
  experimental: { cpus: 2 },
};

export default config;
