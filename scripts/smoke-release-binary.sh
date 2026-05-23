#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/granary-smoke"

cd "$ROOT"
bun build --compile --minify --target=bun-darwin-arm64 src/cli/index.ts --outfile "$OUT"
"$OUT" version
"$OUT" doctor || true

echo "Smoke OK: $OUT"
