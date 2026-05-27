#!/usr/bin/env bash
# Build Granary.dmg containing Granary.app (menubar + embedded CLI).
# Usage: bash scripts/make-granary-dmg.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
APP="$DIST/Granary.app"
VERSION="$(cd "$ROOT" && bun -e 'console.log(require("./package.json").version)')"
DMG="$DIST/Granary-${VERSION}.dmg"

if [[ ! -d "$APP" ]]; then
  echo "Run scripts/build-granary-menubar.sh first" >&2
  exit 1
fi

STAGING="$DIST/dmg-staging"
rm -rf "$STAGING"
mkdir -p "$STAGING"
cp -R "$APP" "$STAGING/"
ln -s /Applications "$STAGING/Applications"

# Create DMG
hdiutil create \
  -volname "Granary" \
  -srcfolder "$STAGING" \
  -ov \
  -format UDZO \
  "$DMG"

rm -rf "$STAGING"

echo "Created: $DMG"
ls -lh "$DMG"
