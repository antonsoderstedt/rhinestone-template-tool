import type { NextConfig } from "next";
import { existsSync } from "node:fs";

/**
 * GitHub Pages serves static files only, under /<repo-name>. `GITHUB_PAGES=true` (set by .github/workflows/pages.yml) builds
 * a static export with that base path; everything else (dev, a normal server) is unchanged.
 */
const isPagesBuild = process.env.GITHUB_PAGES === 'true';
// Personal stencil coordinates belong only to the offline app. The normal
// deployment script stages a clean copy. Also guard direct static exports.
if (isPagesBuild && existsSync('app/studio3/alphabets/localFaces.ts')) {
  throw new Error('Statiska byggen kräver en kopia utan lokala alfabet. Använd scripts/deploy-private.sh --stage=/new/dir.');
}
const basePath = isPagesBuild ? (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '') : '';

const nextConfig: NextConfig = {
  ...(isPagesBuild ? { output: 'export' as const, trailingSlash: true, images: { unoptimized: true } } : {}),
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
