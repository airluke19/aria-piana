import type { NextConfig } from "next";

// Niente redirect HTTPS, HSTS o host fissi: l'app si usa in LAN via HTTP.
const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
  experimental: { cpus: 2 },
};

export default config;
