#!/usr/bin/env bash
# Smoke test for a running TranzLife site: every page loads with its own title, and the API answers from Postgres.
#
#   smoke-test.sh <base-url> [--vercel] [--pages-only | --api-only]
#
#   http://localhost:4173 --pages-only     the built website under `vite preview` (CI)
#   http://localhost:8787 --api-only       the backend started on a test database (CI)
#   https://<deployment>.vercel.app --vercel   a deployment behind Vercel Deployment Protection, through `vercel curl`
#                                              (CI: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID; locally: `vercel login`)
#   https://tranz-life.vercel.app          the live site
set -euo pipefail

BASE="${1:?usage: smoke-test.sh <base-url> [--vercel] [--pages-only | --api-only]}"
BASE="${BASE%/}"
shift
VIA=curl PAGES=1 API=1
for arg in "$@"; do
  case "$arg" in
    --vercel) VIA=vercel ;;
    --pages-only) API=0 ;;
    --api-only) PAGES=0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

# retries cover a cold start: a new Vercel function runs the database migrations on its first request
CURL_ARGS=(-fsSL --retry 6 --retry-delay 3 --retry-all-errors --max-time 60)
FAILED=0

fetch(){
  if [ "$VIA" = vercel ]; then
    vercel curl "$1" --deployment "$BASE" --yes ${VERCEL_TOKEN:+--token "$VERCEL_TOKEN"} -- "${CURL_ARGS[@]}"
  else
    curl "${CURL_ARGS[@]}" "$BASE$1"
  fi
}

# check <path> <text the response must contain>
check(){
  local body
  if ! body="$(fetch "$1" 2>/dev/null)"; then
    echo "FAIL  $1  (no answer or an error status)"; FAILED=1; return
  fi
  if grep -qF -- "$2" <<<"$body"; then
    echo "ok    $1"
  else
    echo "FAIL  $1  (expected to find: $2)"; echo "      got: ${body:0:200}"; FAILED=1
  fi
}

echo "Smoke test: $BASE"
if [ "$PAGES" = 1 ]; then
  check /                 '<title>TranzLife Biosciences</title>'
  check /products         '<title>Our Products | TranzLife'
  check /product-details  '<title>Product Details | TranzLife'
  check /account          '<title>My Account | TranzLife'
  check /admin            '<title>TranzLife Admin</title>'
fi
if [ "$API" = 1 ]; then
  check /api/health       '"database":"postgres"'
  check /api/products     '"products":[{'
fi

if [ "$FAILED" = 1 ]; then echo "Smoke test failed."; exit 1; fi
echo "Smoke test passed."
