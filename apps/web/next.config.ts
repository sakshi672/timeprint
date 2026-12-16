import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@timeprint/ui", "@timeprint/timeline", "@timeprint/contracts"],
};
export default config;
