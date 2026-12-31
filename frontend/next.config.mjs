import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

// TranzLife on Next.js.
// `npm run build` makes a static site in out/ (index.html, policies.html, account.html, admin.html, ... plus _next/),
// so it is hosted like a plain static site: plain files behind nginx or the backend, /api to the backend.
// In development (`npm run dev`), /api goes to the backend on PAYMENT_PORT (8787), and the old addresses
// (policies.html, account.html, ...) open the same pages as /policies, /account, ...
// /stories/<story> and /products/<product> open the Stories and Products pages, which draw themselves here; on the
// live site the backend sends them filled in (backend/src/modules/seo), and it also makes the sitemap and llms.txt.
const backend = `http://localhost:${process.env.PAYMENT_PORT || 8787}`;
const PAGES = ['stories', 'products', 'policies', 'sitemap', 'account', 'admin', 'about', 'benefits', 'process', 'science', 'contact'];

export default function config(phase) {
  const build = phase === PHASE_PRODUCTION_BUILD;
  return {
    reactStrictMode: true,
    // ngrok links, plus this laptop's Wi-Fi address so a phone on the same Wi-Fi can open the dev site
    allowedDevOrigins: ['*.ngrok-free.app', '*.ngrok-free.dev', '*.ngrok.io', '192.168.1.32'],
    // frontend/ is its own project (the repo root has another package-lock.json)
    outputFileTracingRoot: here,
    // Keep production build artifacts out of .next so running `npm run build` never disrupts a live `npm run dev` server.
    ...(build ? { distDir: '.next-build', output: 'export' } : {}),
    images: { unoptimized: true, disableStaticImages: true },
    // the backend's address in the browser; '/api' when the site and the backend share a domain
    env: {
      NEXT_PUBLIC_PAYMENT_API: (process.env.NEXT_PUBLIC_PAYMENT_API ?? '/api').trim(),
      NEXT_PUBLIC_CONTACT_ENDPOINT: process.env.NEXT_PUBLIC_CONTACT_ENDPOINT ?? ''
    },
    ...(build ? {} : {
      // `npm run dev` compiles each page the first time it is opened. By default it drops a page again after a minute, or when
      // more than 5 are open, so going round the admin panel compiled the same pages over and over; keep them for 2 hours
      onDemandEntries: { maxInactiveAge: 2 * 60 * 60 * 1000, pagesBufferLength: 60 },
      async rewrites() {
        return [
          { source: '/api/:path*', destination: `${backend}/api/:path*` },
          { source: '/sitemap.xml', destination: `${backend}/sitemap.xml` },
          { source: '/llms.txt', destination: `${backend}/llms.txt` },
          { source: '/llms-full.txt', destination: `${backend}/llms-full.txt` },
          { source: '/stories/:story', destination: '/stories' },
          { source: '/products/:product', destination: '/products' },
          { source: '/product.html', destination: '/products' },
          { source: '/index.html', destination: '/' },
          ...PAGES.map(p => ({ source: `/${p}.html`, destination: `/${p}` }))
        ];
      }
    }),
    webpack(cfg) {
      // the scripts import images, videos, 3D models and fonts to get their address (as they did under Vite)
      cfg.module.rules.push(
        { test: /\.(png|jpe?g|webp|gif|svg|mp4|webm|glb|gltf|hdr|woff2)$/i, resourceQuery: { not: [/url/] }, type: 'asset/resource' },
        { resourceQuery: /url/, type: 'asset/resource' }
      );
      return cfg;
    }
  };
}
