import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@polkadot/util", "@polkadot/util-crypto", "@polkadot/keyring"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
