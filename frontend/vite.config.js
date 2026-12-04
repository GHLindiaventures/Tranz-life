import { defineConfig, loadEnv } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` makes a normal static site in dist/ for hosting.
// `npm run build:single` makes one self-contained dist-single/index.html you can email or open from disk.
// In dev and preview, /api is passed to the payment server (`npm run server`), so VITE_PAYMENT_API=/api works locally.
export default defineConfig(({ command, mode }) => {
  const single = mode === 'single';
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = { '/api': `http://localhost:${env.PAYMENT_PORT || 8787}` };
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
    plugins: single ? [viteSingleFile()] : [],
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false }
      : {
        outDir: 'dist',
        chunkSizeWarningLimit: 900,
        rollupOptions: {
          input: {
            main: 'index.html',
            products: 'products.html',
            productDetails: 'product-details.html',
            stories: 'stories.html',
            policies: 'policies.html',
            account: 'account.html',
            admin: 'admin.html'
          }
        }
      },
    test: { environment: 'node', include: ['tests/**/*.test.js'] }
  };
});
