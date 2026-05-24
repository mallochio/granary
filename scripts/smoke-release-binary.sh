#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/granary-smoke"

cd "$ROOT"
bun build --compile --minify --target=bun-darwin-arm64 src/cli/index.ts --outfile "$OUT"
"$OUT" version
"$OUT" doctor || true

# Headless chat TUI smoke (uses Bun from PATH when running in CI)
export PATH="${HOME}/.bun/bin:${PATH}"
if command -v bun >/dev/null 2>&1; then
  bun run smoke:tui
else
  echo "warn: bun not on PATH — skipping smoke:tui"
fi

echo "Smoke OK: $OUT"
