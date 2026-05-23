#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${1:-$ROOT/dist}"
mkdir -p "$OUT_DIR"

cd "$ROOT"
bun build --compile --minify \
  --target=bun-darwin-arm64 \
  src/cli/index.ts \
  --outfile "$OUT_DIR/granary-darwin-arm64"

bun build --compile --minify \
  --target=bun-darwin-x64 \
  src/cli/index.ts \
  --outfile "$OUT_DIR/granary-darwin-x64"

bun build --compile --minify \
  --target=bun-linux-x64 \
  src/cli/index.ts \
  --outfile "$OUT_DIR/granary-linux-x64"

echo "Built:"
ls -la "$OUT_DIR"/granary-*
