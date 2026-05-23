#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
APP="$DIST/Granary.app"
DMG="$DIST/Granary-ts.dmg"

if [[ ! -d "$APP" ]]; then
  echo "Run scripts/build-granary-app.sh first"
  exit 1
fi

STAGING="$DIST/dmg-staging"
rm -rf "$STAGING"
mkdir -p "$STAGING"
cp -R "$APP" "$STAGING/"
ln -s /Applications "$STAGING/Applications"

hdiutil create -volname "Granary" -srcfolder "$STAGING" -ov -format UDZO "$DMG"
echo "Created $DMG"
