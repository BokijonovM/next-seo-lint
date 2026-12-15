import type { NextConfig } from "next";

const config: NextConfig = {
  async redirects() {
    return [{ source: "/shop", destination: "/products", permanent: true }];
  },
};

export default config;
