#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SYNC_ENABLED=0
url="http://localhost:3031/rhinestone?tool=atelier"

studio_is_running() {
  /usr/bin/curl -q -fs --noproxy '*' --max-time 2 -H 'X-Studio-Local: 1' \
    'http://127.0.0.1:3031/_atelier/status' | /usr/bin/grep -q '"image":'
}

if [[ "${1:-}" == "--check" ]]; then
  studio_is_running && print "$url"
  exit $?
fi
if studio_is_running; then
  /usr/bin/open "$url"
  exit 0
fi
if [[ ! -s .next/BUILD_ID ]]; then
  if [[ -s public/design-library/studio2/pack.json ]]; then
    export NEXT_PUBLIC_STUDIO_PRIVATE=1
  fi
  npm run build
fi
print 'Låt det här fönstret vara öppet medan du arbetar. Avsluta med Ctrl+C.'
(
  for attempt in {1..40}; do
    if studio_is_running; then
      /usr/bin/open "$url"
      exit 0
    fi
    sleep 1
  done
) &
export NODE_ENV=production
exec node scripts/local-design/start.mjs
