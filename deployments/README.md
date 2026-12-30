# Deployments

All deployment configurations and multi-service orchestration scripts live in `deployments/`.

## Structure

- `vercel.json` (repo root) — Vercel headers, clean URLs, `/admin` rewrites, `frontend/` build settings (`npm --prefix frontend run build` → `frontend/out`), and `/api/*` → the backend as a Vercel Function (`api/index.js`, needs `DATABASE_URL`; see backend/README.md → Going live).
- `deployments/scripts/deploy-vercel.mjs` — Builds `frontend/`, prepares `.vercel/output` with all rewrites, and deploys to Vercel (`npm run deploy`).
- `deployments/scripts/dev.mjs` — Starts `backend/` API (`--watch`) and the `frontend/` Next.js dev server together (`npm run dev`).
- `deployments/scripts/start.mjs` — Builds `frontend/` and runs the unified Express server serving both `frontend/out` and `/api` (`npm start`).

## Vercel Deployment

From the repository root:

```bash
npm run deploy          # Vercel production deployment (the live site, tranzlife.in, is nginx + the Node server: see README.md → Deploy)
npm run deploy:preview  # Preview deployment
```

> **Note:** `vercel.json` must stay at the repository root: Vercel only reads it from the project Root Directory, which is the repo root for GitHub deployments.
