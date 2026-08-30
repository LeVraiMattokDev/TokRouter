import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.buymeacoffee.com" },
    ],
  },
  experimental: {
    // Server Action par défaut à 1 Mo — trop petit pour uploader un
    // installeur PinLLM (voir uploadPinllmReleaseAction). Doit rester
    // synchronisé avec MAX_RELEASE_FILE_BYTES (src/lib/pinllm-releases.ts).
    serverActions: {
      bodySizeLimit: "300mb",
    },
  },
};

export default withNextIntl(nextConfig);
