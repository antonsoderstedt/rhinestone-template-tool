#!/usr/bin/env bash
# Builds the app as a static site and uploads it to Cloudflare (Workers static assets + the sync Worker + a D1 database),
# optionally with your private libraries.
#
#   scripts/deploy-private.sh              the app only (nothing licensed)
#   scripts/deploy-private.sh --with-libs  the app plus public/design-library and public/font-library
#   scripts/deploy-private.sh --stage=/new/dir [--with-libs]  build and verify locally without deploying
#   scripts/deploy-private.sh --dev        build and run locally on http://localhost:8787 (no login, local database)
#
# The build happens in a temporary copy, so your working folder is left alone. Log in once first: npx wrangler login
# Protect the site with Cloudflare Access BEFORE using --with-libs (see docs/decisions/0034-private-deployment-on-cloudflare.md).
# For a private upload set CF_STUDIO_ORIGIN=https://<worker>.<account>.workers.dev
#
# For sync, create .env.cloudflare (git-ignored) with:
#   CF_TEAM_DOMAIN=https://<your-team>.cloudflareaccess.com
#   CF_POLICY_AUD=<the Access application's Audience (AUD) tag>
# For a nightly backup of the database into R2 (ADR 0078), make a bucket once (npx wrangler r2 bucket create <name>) and add:
#   CF_BACKUP_BUCKET=<the bucket's name>
set -euo pipefail

MODE=deploy
WITH_LIBS=0
for arg in "$@"; do
  case "$arg" in
    --with-libs) WITH_LIBS=1 ;;
    --stage=*) MODE=stage; STAGE="${arg#--stage=}" ;;
    --dev) MODE=dev ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# The temporary build copy excludes .git. Resolve the revision here, before
# copying, so a staged or deployed site can be matched to the reviewed commit.
REVISION=""
if [ "$MODE" != dev ] && git -C "$ROOT" rev-parse --verify HEAD >/dev/null 2>&1; then
  REVISION="$(git -C "$ROOT" rev-parse --verify HEAD)"
  if [ -n "$(git -C "$ROOT" status --porcelain)" ]; then REVISION="$REVISION-modified"; fi
fi
if [ "$MODE" = deploy ] && [ -f "$ROOT/.env.cloudflare" ]; then
  set -a; . "$ROOT/.env.cloudflare"; set +a
fi
NAME="${CF_WORKER_NAME:-rhinestone-studio}"
DB_NAME="${CF_DB_NAME:-rhinestone-sync}"
[[ "$NAME" =~ ^[a-z0-9-]+$ && "$DB_NAME" =~ ^[a-zA-Z0-9_-]+$ ]] || { echo 'Invalid Cloudflare resource name.' >&2; exit 1; }
if [ "$MODE" = stage ]; then
  [[ "$STAGE" = /* && ! -e "$STAGE" ]] || { echo "Use a new absolute staging directory." >&2; exit 1; }
fi
if [ "$MODE" = dev ] && [ -f "$ROOT/public/design-library/studio2/pack.json" ]; then WITH_LIBS=1; fi
DEFAULT_EDITOR=2
if [ "$WITH_LIBS" = 1 ] || [ "$MODE" = dev ]; then DEFAULT_EDITOR=3; fi
if [ "$WITH_LIBS" = 1 ]; then
  for file in design-library/index.json design-library/studio2/pack.json font-library/catalog.json; do
    [ -s "$ROOT/public/$file" ] || { echo "Incomplete private library: $file. Prepare the library first." >&2; exit 1; }
  done
fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "Copying the project to a temporary folder..."
rsync -a --exclude .git --exclude .next --exclude node_modules --exclude 'public/fonts' --exclude 'public/design-library' \
  --exclude '/app/studio3/alphabets/faces/' --exclude '/app/studio3/alphabets/localFaces.ts' \
  --exclude 'public/font-library' --exclude .claude --exclude '.env*' --exclude backups --exclude .wrangler --exclude test-results --exclude playwright-report --exclude out --exclude output --exclude '*.zip' "$ROOT"/ "$WORK"/
cp -Rc "$ROOT/node_modules" "$WORK/node_modules" 2>/dev/null || cp -R "$ROOT/node_modules" "$WORK/node_modules"

cd "$WORK"
node scripts/prepare-pages-build.mjs
node scripts/build-studio2.mjs
GITHUB_PAGES=true NEXT_PUBLIC_STUDIO_PRIVATE="$WITH_LIBS" NEXT_PUBLIC_STUDIO_DEFAULT="$DEFAULT_EDITOR" NEXT_PUBLIC_BASE_PATH= NEXT_PUBLIC_SYNC_ENABLED=1 npx next build
if [ -n "$REVISION" ]; then printf '%s\n' "$REVISION" > out/studio-version.txt; fi

if [ "$WITH_LIBS" = "1" ]; then
  # Only ship the indexed library. Rebuild the packed version from the exact
  # files included for V1, never from an unrelated cached test build.
  mkdir -p out/design-library/studio2
  cp "$ROOT/public/design-library/studio2/pack.json" out/design-library/studio2/
  node_modules/.bin/tsx scripts/prepare-studio2-catalog.ts "$ROOT/public/design-library" out/design-library/studio2
  node_modules/.bin/tsx scripts/audit-design-library.ts out/design-library --index-copy
  cp -R "$ROOT/public/font-library" out/font-library
  (cd "$ROOT" && npx --no-install tsx scripts/build-rhinestone-font-assets.ts "$WORK/out/font-library/rhinestone")
  (cd "$ROOT" && npx --no-install tsx scripts/check-letter-library.ts "$WORK/out/font-library/alphabets")
  node_modules/.bin/tsx scripts/complete-studio-alphabets.ts out
  node_modules/.bin/tsx scripts/verify-studio-package.ts out --private
else
  node_modules/.bin/tsx scripts/verify-studio-package.ts out --public
fi
if [ "$MODE" = stage ]; then
  mkdir "$STAGE"
  cp -R out "$STAGE/out"
  cp -R worker src "$STAGE/"
  exit 0
fi

if [ "$MODE" = "dev" ]; then
  DB_ID="00000000-0000-0000-0000-000000000000"
  VARS='"vars": { "ALLOW_UNAUTHENTICATED": "true" }'
else
  : "${CF_TEAM_DOMAIN:?Set CF_TEAM_DOMAIN in .env.cloudflare}"
  : "${CF_POLICY_AUD:?Set CF_POLICY_AUD in .env.cloudflare}"
  # The database that holds the synced designs: found by name, created the first time.
  DB_ID="$(node_modules/.bin/wrangler d1 list --json | python3 -c "import json,sys; print(next((d['uuid'] for d in json.load(sys.stdin) if d['name']=='$DB_NAME'), ''))")"
  if [ -z "$DB_ID" ]; then
    if [ "$WITH_LIBS" = 1 ]; then echo "Private upload requires the existing database." >&2; exit 1; fi
    echo "Creating the database '$DB_NAME'..."
    node_modules/.bin/wrangler d1 create "$DB_NAME" >/dev/null
    DB_ID="$(node_modules/.bin/wrangler d1 list --json | python3 -c "import json,sys; print(next(d['uuid'] for d in json.load(sys.stdin) if d['name']=='$DB_NAME'))")"
  fi
  VARS="\"vars\": { \"TEAM_DOMAIN\": \"$CF_TEAM_DOMAIN\", \"POLICY_AUD\": \"$CF_POLICY_AUD\" }"
fi

# Cloudflare refuses a date in the future and counts in UTC, which is behind local time for some hours after midnight: use today in UTC.
# The local runtime (dev mode, the e2e tests) is pinned and can trail Cloudflare by weeks, and refuses a date newer than it knows,
# so dev uses a fixed older date. A deploy uses today's.
if [ "$MODE" = "dev" ]; then COMPAT_DATE="2026-11-01"; else COMPAT_DATE="$(python3 -c "import datetime; print(datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d'))")"; fi

# The nightly backup into R2: only when the owner has named a bucket (ADR 0078). Without it the Worker has no BACKUP binding and does nothing.
BACKUP_JSON=""
if [ -n "${CF_BACKUP_BUCKET:-}" ] && [ "$MODE" != "dev" ]; then
  BACKUP_JSON="\"r2_buckets\": [{ \"binding\": \"BACKUP\", \"bucket_name\": \"$CF_BACKUP_BUCKET\" }], \"triggers\": { \"crons\": [\"17 3 * * *\"] },"
fi

cat > wrangler.jsonc <<JSON
{
  "name": "$NAME",
  "compatibility_date": "$COMPAT_DATE",
  "main": "worker/index.ts",
  "workers_dev": true,
  "preview_urls": false,
  "assets": { "directory": "./out", "not_found_handling": "404-page", "run_worker_first": ["/api/sync/*", "/api/catalog/*", "/api/track/*", "/api/site/*", "/api/library/*", "/api/admin/*", "/api/share", "/api/share/*"] },
  "d1_databases": [{ "binding": "DB", "database_name": "$DB_NAME", "database_id": "$DB_ID" }],
  $BACKUP_JSON
  $VARS
}
JSON

if [ "$MODE" = "dev" ]; then
  echo "Running locally: http://localhost:8787 (no login; open it also as http://127.0.0.1:8787 to act as a second device)"
  # The version pinned in package.json (copied with node_modules), so a test run does not change when Wrangler releases.
  npx --no-install wrangler dev --local --port 8787 --persist-to "$WORK/.state"
else
  if [ "$WITH_LIBS" = 1 ]; then
    node_modules/.bin/tsx scripts/check-private-access.ts "$NAME" "${CF_STUDIO_ORIGIN:?Set CF_STUDIO_ORIGIN for the private Worker}" "$CF_TEAM_DOMAIN" "$DB_ID"
  fi
  echo "Uploading to Cloudflare as '$NAME'..."
  node_modules/.bin/wrangler deploy
fi
