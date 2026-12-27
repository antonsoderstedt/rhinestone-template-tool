#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_STUDIO_PRIVATE=1 NEXT_PUBLIC_SYNC_ENABLED=0
ready() { [[ "$(curl --noproxy '*' -fsS --max-time 1 http://127.0.0.1:3033/_studio3/ready 2>/dev/null || true)" == studio3 ]]; }
if ! ready; then
  if [[ ! -x node_modules/.bin/next || ! -f .next/BUILD_ID ]]; then
    echo 'Bygg prototypen först med npm ci och npm run build i denna arbetskopia.'
    exit 1
  fi
  log="${TMPDIR:-/tmp}/rhinestone-studio3-$UID.log"
  umask 077
  NODE_ENV=production nohup node scripts/local-design/start.mjs --studio3 >> "$log" 2>&1 </dev/null &!
  for i in {1..100}; do
    ready && break
    sleep .25
  done
  if ! ready; then
    echo "Starten misslyckades. Kontrollera om port 3033 är ledig och läs $log."
    exit 1
  fi
fi
open 'http://localhost:3033/studio3'
