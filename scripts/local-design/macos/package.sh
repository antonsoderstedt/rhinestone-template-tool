#!/bin/bash
# Keep the offline application independent of the checkout and its permissions.
# Package only runtime files and already-installed local model binaries/weights.
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"
cd "$here/../../.."
id="$(cat .next/BUILD_ID)"
[[ "$id" =~ ^[a-zA-Z0-9_-]+$ && -s public/studio-runtime/editor.js ]] || { echo 'Build the local studio first.' >&2; exit 1; }
target="$HOME/Library/Application Support/Rhinestone Studio/Offline/$id"
models="${STUDIO_MODEL_DIR:-../work/local-design}"
web="$target/web"
runtime="$target/work/local-design"
[[ ! -e "$target" ]] || { echo "Already packaged at $target. Use a fresh build for another version." >&2; exit 1; }
mkdir -p "$web/app/studio3/crystal/free" "$web/scripts/local-design" "$web/studio2" "$runtime"
# APFS clones are separate files. Rebuilding the checkout leaves this copy intact.
# The press image directory under public is a relative symlink in the repo.
cp -cR .next node_modules public PRESS-STUDIO-mockups "$web/"
for photo in PRESS-STUDIO-mockups/*.png; do
  cmp "$photo" "$web/public/press-studio-mockups/${photo##*/}"
done
cp package.json next.config.ts "$web/"
cp app/studio3/crystal/intents.mjs "$web/app/studio3/crystal/"
cmp app/studio3/crystal/intents.mjs "$web/app/studio3/crystal/intents.mjs"
cp app/studio3/crystal/free/schema.mjs "$web/app/studio3/crystal/free/"
cmp app/studio3/crystal/free/schema.mjs "$web/app/studio3/crystal/free/schema.mjs"
cp scripts/local-design/{archive,bridge,compose,errors,extra,image,landmarks,setup-image,start,text,vision}.mjs "$web/scripts/local-design/"
cp scripts/local-design/landmarks.swift "$web/scripts/local-design/"
cp studio2/atelier{Dimensions,Instructions}.mjs "$web/studio2/"
if [[ -x "$models/text/bin/ollama" && -d "$models/text/models" ]]; then
  mkdir -p "$runtime/text/home" "$runtime/text/temp"
  cp -cR "$models/text/bin" "$models/text/models" "$runtime/text/"
fi
if [[ -x "$models/image/draw-things-cli" && -d "$models/image/models" ]]; then
  mkdir -p "$runtime/image/Documents/Models" "$runtime/image/tmp"
  cp -cR "$models/image/draw-things-cli" "$models/image/models" "$runtime/image/"
fi
cmp .next/BUILD_ID "$web/.next/BUILD_ID"
cmp public/studio-runtime/editor.js "$web/public/studio-runtime/editor.js"
printf '%s\n' "$web"
