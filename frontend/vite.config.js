import { defineConfig, loadEnv } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { seoPlugin } from './scripts/seo-plugin.js';

// `npm run build` makes a normal static site in dist/ for hosting.
// `npm run build:single` makes one self-contained dist-single/index.html you can email or open from disk.
// In dev and preview, /api is passed to the payment server (`npm run server`), so VITE_PAYMENT_API=/api works locally.
export default defineConfig(({ command, mode }) => {
  const single = mode === 'single';
  const env = loadEnv(mode, process.cwd(), '');
  const api = `http://localhost:${env.PAYMENT_PORT || 8787}`;
  // the backend also makes the sitemap and llms.txt (they list the stories and products that are in the database)
  const proxy = { '/api': api, '/sitemap.xml': api, '/llms.txt': api };
  // the address every page is filed under in search engines (src/seo/site.js)
  const siteUrl = (process.env.SEO_SITE_URL ?? env.SEO_SITE_URL ?? '').trim();
  const paymentApi = (process.env.VITE_PAYMENT_API ?? env.VITE_PAYMENT_API ?? '').trim()
    || (command === 'build' && !single ? '/api' : '');
  return {
    base: single ? './' : '/',
    ...(paymentApi ? { define: { 'import.meta.env.VITE_PAYMENT_API': JSON.stringify(paymentApi) } } : {}),
    server: {
      host: true,
      proxy,
      allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.app', '.ngrok.io', 'albertine-nonempathic-heaven.ngrok-free.dev'],
      watch: {
        ignored: ['**/*.mp4', '**/dist/**', '**/dist-single/**']
      }
    },
    preview: {
      host: true,
      proxy,
      allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.app', '.ngrok.io', 'albertine-nonempathic-heaven.ngrok-free.dev']
    },
    plugins: single ? [viteSingleFile()] : [seoPlugin({ siteUrl })],
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false }
      : {
        outDir: 'dist',
        chunkSizeWarningLimit: 900,
        rollupOptions: {
          input: {
            main: 'index.html',
            stories: 'stories.html',
            product: 'product.html',
            policies: 'policies.html',
            sitemap: 'sitemap.html',
            account: 'account.html',
            admin: 'admin.html'
          }
        }
      },
    test: { environment: 'node', include: ['tests/**/*.test.js'] }
  };
});
