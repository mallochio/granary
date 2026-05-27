#!/usr/bin/env bash
# Build styled Granary.dmg containing Granary.app.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
APP="$DIST/Granary.app"
VERSION="$(cd "$ROOT" && bun -e 'console.log(require("./package.json").version)')"
DMG="$DIST/Granary-${VERSION}.dmg"
RW_DMG="$DIST/Granary-${VERSION}-rw.dmg"
MOUNT_POINT="/Volumes/Granary"
BG_DIR_NAME=".background"
BG_SVG="$DIST/dmg-background.svg"
BG_PNG="$DIST/dmg-background.png"
STAGING="$DIST/dmg-staging"

if [[ ! -d "$APP" ]]; then
  echo "Run scripts/build-granary-menubar.sh first" >&2
  exit 1
fi

ROOT_DIR="$DIST" python3 - <<'PY'
from pathlib import Path
import os
root = Path(os.environ["ROOT_DIR"])
svg = root / "dmg-background.svg"
svg.write_text('''<svg xmlns="http://www.w3.org/2000/svg" width="660" height="420" viewBox="0 0 660 420">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#335f50"/>
      <stop offset="100%" stop-color="#214338"/>
    </linearGradient>
  </defs>
  <rect width="660" height="420" fill="url(#bg)"/>
  <rect x="32" y="32" width="596" height="356" rx="24" fill="#f3ead8" fill-opacity="0.08" stroke="#f3ead8" stroke-opacity="0.18"/>
  <text x="70" y="95" fill="#f6eedf" font-size="34" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="600">Drag Granary to Applications</text>
  <text x="72" y="130" fill="#dbe5dc" font-size="17" font-family="Helvetica Neue, Helvetica, Arial, sans-serif">Menubar app first. CLI installs on first launch.</text>
  <path d="M248 232 L420 232" stroke="#f6eedf" stroke-width="10" stroke-linecap="round"/>
  <path d="M420 232 L385 204" stroke="#f6eedf" stroke-width="10" stroke-linecap="round"/>
  <path d="M420 232 L385 260" stroke="#f6eedf" stroke-width="10" stroke-linecap="round"/>
  <g stroke="#f1e6cf" stroke-width="7" stroke-linecap="round" fill="#f1e6cf">
    <path d="M108 286 L122 176"/>
    <ellipse cx="136" cy="190" rx="15" ry="9" transform="rotate(32 136 190)"/>
    <ellipse cx="140" cy="220" rx="15" ry="9" transform="rotate(22 140 220)"/>
    <ellipse cx="138" cy="250" rx="15" ry="9" transform="rotate(14 138 250)"/>
    <ellipse cx="92" cy="204" rx="15" ry="9" transform="rotate(-32 92 204)"/>
    <ellipse cx="88" cy="234" rx="15" ry="9" transform="rotate(-22 88 234)"/>
    <ellipse cx="92" cy="264" rx="15" ry="9" transform="rotate(-14 92 264)"/>
  </g>
</svg>''')
PY

qlmanage -t -s 1320 -o "$DIST" "$BG_SVG" >/dev/null 2>&1
mv "$BG_SVG".png "$BG_PNG"

rm -rf "$STAGING"
mkdir -p "$STAGING/$BG_DIR_NAME"
cp -R "$APP" "$STAGING/"
ln -s /Applications "$STAGING/Applications"
cp "$BG_PNG" "$STAGING/$BG_DIR_NAME/background.png"

hdiutil detach "$MOUNT_POINT" >/dev/null 2>&1 || true
rm -f "$RW_DMG" "$DMG"
hdiutil create -srcfolder "$STAGING" -volname "Granary" -fs HFS+ -fsargs "-c c=64,a=16,e=16" -format UDRW "$RW_DMG" >/dev/null
DEVICE="$(hdiutil attach -readwrite -noverify -noautoopen "$RW_DMG" | awk '/Apple_HFS/ {print $1; exit}')"

osascript <<EOF >/dev/null
 tell application "Finder"
   tell disk "Granary"
     open
     set current view of container window to icon view
     set toolbar visible of container window to false
     set statusbar visible of container window to false
     set bounds of container window to {140, 140, 800, 560}
     set viewOptions to the icon view options of container window
     set arrangement of viewOptions to not arranged
     set icon size of viewOptions to 128
     set text size of viewOptions to 14
     set background picture of viewOptions to file ".background:background.png"
     set position of item "Granary.app" of container window to {170, 235}
     set position of item "Applications" of container window to {500, 235}
     close
     open
     update without registering applications
     delay 2
   end tell
 end tell
EOF

chmod -Rf go-w "$MOUNT_POINT" >/dev/null 2>&1 || true
sync
hdiutil detach "$DEVICE" >/dev/null
hdiutil convert "$RW_DMG" -format UDZO -imagekey zlib-level=9 -o "$DMG" >/dev/null
rm -f "$RW_DMG"
rm -rf "$STAGING"

echo "Created: $DMG"
ls -lh "$DMG"
