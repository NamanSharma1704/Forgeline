import type { NextConfig } from 'next';

/**
 * Forgeline is a static site: every page is pre-rendered at build time and served from a CDN with
 * no server behind it. See docs/build-plan.md section 0.
 *
 * `output: 'export'` is what keeps that promise honest. It fails the build if a page ever reaches
 * for a request-time feature, which is exactly the guard we want while the site stays static.
 *
 * Images are pre-converted to WebP in three sizes by scripts/fetch-images.mjs, so Next's image
 * optimiser has nothing to add and is turned off.
 */
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  // No badge over the page while developing: the preview shows what players see.
  devIndicators: false,
  // Names this build. The service worker's cache carries it, and an open page looks for its own there
  // to tell whether a newer build has taken over (src/components/ServiceWorkerManager.tsx).
  env: {
    BUILD_VERSION: `${process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'}-${new Date().toISOString()}`,
  },
};

export default nextConfig;
