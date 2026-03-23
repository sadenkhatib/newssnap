import os from "node:os";

const localOrigins = ["localhost", "127.0.0.1"];

for (const addresses of Object.values(os.networkInterfaces())) {
  for (const address of addresses ?? []) {
    if (address.family === "IPv4" && !address.internal) {
      localOrigins.push(address.address);
    }
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: [...new Set(localOrigins)]
};

export default nextConfig;
