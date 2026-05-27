#!/usr/bin/env bash
# Notarize and staple a DMG using notarytool.
set -euo pipefail

DMG_PATH="${1:-}"
if [[ -z "$DMG_PATH" || ! -f "$DMG_PATH" ]]; then
  echo "Usage: bash scripts/notarize-dmg.sh dist/Granary-*.dmg" >&2
  exit 1
fi

: "${APPLE_NOTARY_APPLE_ID:?APPLE_NOTARY_APPLE_ID is required}"
: "${APPLE_NOTARY_TEAM_ID:?APPLE_NOTARY_TEAM_ID is required}"
: "${APPLE_NOTARY_PASSWORD:?APPLE_NOTARY_PASSWORD is required}"

xcrun notarytool submit "$DMG_PATH" \
  --apple-id "$APPLE_NOTARY_APPLE_ID" \
  --team-id "$APPLE_NOTARY_TEAM_ID" \
  --password "$APPLE_NOTARY_PASSWORD" \
  --wait

xcrun stapler staple "$DMG_PATH"
spctl --assess --type open --verbose=4 "$DMG_PATH"

echo "Notarized: $DMG_PATH"
