import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep `next dev` from generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The translator moved to the home page; the report and old links use /ceviri.
  async redirects() {
    return [{ source: "/ceviri", destination: "/", permanent: true }];
  },
};

export default nextConfig;
