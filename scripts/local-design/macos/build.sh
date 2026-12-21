#!/bin/bash
# Build outside the source tree. Installation is separate to preserve existing aliases.
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$src/../../.." && pwd)"
output="${1:?Supply an empty output directory}"
runtime="${2:-$root}"
[[ -r "$runtime/.next/BUILD_ID" && -r "$runtime/scripts/local-design/start.mjs" ]] || { echo 'Missing local build.' >&2; exit 1; }
runtime="$(cd "$runtime" && pwd)"
mkdir -p "$output"
output="$(cd "$output" && pwd)"
app="$output/Rhinestone Studio.app"
if [[ -e "$app" || -e "$output/Studio.iconset" ]]; then
  echo 'Choose a new destination for this build.' >&2
  exit 1
fi
cd "$root"
mkdir -p "$output/Studio.iconset" "$app/Contents/MacOS" "$app/Contents/Resources"
node "$src/icon.mjs" "$output/Studio.iconset"
iconutil -c icns "$output/Studio.iconset" -o "$app/Contents/Resources/Studio.icns"
cp node_modules/lucide-react/LICENSE "$app/Contents/Resources/Lucide.txt"
plutil -lint "$src/Info.plist"
cp "$src/Info.plist" "$app/Contents/"
clang -fobjc-arc -framework Cocoa -Wall -Werror -O -DSTUDIO_ROOT="\"$runtime\"" "$src/Launcher.m" -o "$app/Contents/MacOS/RhinestoneStudio"
clang -fobjc-arc -framework Foundation -Wall -Werror -O "$src/Alias.m" -o "$output/MakeAlias"
codesign --force --sign - "$app"
codesign --verify --strict --verbose "$app"
ls -l "$app/Contents/MacOS/RhinestoneStudio" "$output/MakeAlias"
