# Deployments

All deployment configurations and multi-service orchestration scripts live in `deployments/`.

## Structure

- `deployments/vercel/vercel.json` — Vercel headers, clean URLs, `/admin` & `/api/admin` rewrites, and `frontend/` build settings (`npm --prefix frontend run build` → `frontend/dist`).
- `deployments/scripts/dev.mjs` — Starts `backend/` API (`--watch`) and `frontend/` Vite dev server together (`npm run dev`).
- `deployments/scripts/start.mjs` — Builds `frontend/` and runs the unified Express server serving both `frontend/dist` and `/api` (`npm start`).

## Vercel CLI Deployment

From the repository root:

```bash
vercel --local-config deployments/vercel/vercel.json
```

> **Note:** For automatic GitHub → Vercel deployments from the repository root, ensure Vercel uses `deployments/vercel/vercel.json` (or copy/link `vercel.json` to the Vercel Root Directory).
