#!/usr/bin/env bash
# Full release build: CLI binary + menubar app + DMG.
# Usage: bash scripts/build-release.sh [arm64|x64]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ARCH="${1:-$(uname -m)}"

echo "=== Building Granary release ($ARCH) ==="

# 1. Build menubar app with embedded CLI
bash "$ROOT/scripts/build-granary-menubar.sh" "$ARCH"

# 2. Create DMG
bash "$ROOT/scripts/make-granary-dmg.sh"

if [[ -n "${APPLE_NOTARY_APPLE_ID:-}" ]]; then
  bash "$ROOT/scripts/notarize-dmg.sh" "$ROOT/dist/Granary-$(cd "$ROOT" && bun -e 'console.log(require("./package.json").version)').dmg"
fi

echo ""
echo "=== Release build complete ==="
echo "App: $ROOT/dist/Granary.app"
echo "DMG: $ROOT/dist/Granary-*.dmg"
