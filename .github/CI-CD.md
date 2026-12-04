# CI/CD

GitHub Actions builds, tests and deploys the site. Vercel no longer deploys on its own (`"git": { "deploymentEnabled": false }` in `vercel.json`).

```
feature branch ──PR──► develop ──────────────► https://tranz-life.vercel.app
                 │                    │
                 │ pull-request.yml   │ deploy-production.yml
                 │  CI                │  CI
                 │  preview deploy    │  deploy (not live) → smoke test → go live → check → roll back if it fails
                 │  smoke test        │
                 │  link on the PR    │
```

| File | Runs when | Does |
|---|---|---|
| `workflows/ci.yml` | called by the two below, or by hand | Frontend: install, tests, build, every page loads, size report. Backend: migrations on a fresh Postgres (twice), server starts, `/api/health` and `/api/products` answer |
| `workflows/pull-request.yml` | a PR into `develop` or `main` is opened or updated | CI, then a Vercel preview of the PR, smoke-tested, with its link commented on the PR |
| `workflows/deploy-production.yml` | a push to `develop` (a merged PR), or by hand | CI, then a production deploy that only goes live after its smoke test passes, with automatic rollback |
| `scripts/smoke-test.sh` | used by all three | Checks the five pages and the API of any running copy of the site |
| `dependabot.yml` | weekly | Dependency update PRs into `develop` |

## One-time setup

1. **Vercel token**: on vercel.com, go to Account Settings > Tokens > Create, scoped to the `ghl-india-ventures` team.
2. **GitHub secret**: in the repo, go to Settings > Secrets and variables > Actions > New repository secret. Name it `VERCEL_TOKEN` and paste the token.
3. **Branch rules**: go to Settings > Rules > Rulesets > New branch ruleset, targeting `develop` and `main`:
   - Require a pull request before merging (1 approval)
   - Require status checks to pass: `CI / Frontend build`, `CI / Backend smoke test` and `Preview deploy`
   - Block force pushes
4. Optional: under Settings > Environments > `production`, add required reviewers if a person should approve each go-live.

## Everyday use

- Work on your own branch. Open a PR into `develop`. Wait for the checks and the preview comment, then check the preview.
- Merge the PR. The site goes live within a few minutes; follow it in the Actions tab.
- To redeploy without a code change, go to Actions > Deploy production > Run workflow (branch `develop`).
- To undo a bad release by hand, run `npx vercel rollback` or use Instant Rollback in the Vercel dashboard.
