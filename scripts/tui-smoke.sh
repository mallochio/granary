#!/usr/bin/env bash
# macOS manual TUI smoke helper — seeds a demo GRANARY_HOME and prints next steps.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export GRANARY_HOME="${GRANARY_HOME:-/tmp/granary-tui-smoke}"
export PATH="${HOME}/.bun/bin:${PATH}"

cd "$ROOT"
bun scripts/tui-demo-fixture.ts

echo ""
echo "=== Granary TUI smoke (macOS) ==="
echo "GRANARY_HOME=$GRANARY_HOME"
echo ""
echo "Headless (automated):"
echo "  bun run smoke:tui"
echo ""
echo "Interactive (requires Terminal TTY):"
echo "  granary chat --tui"
echo "  granary open demo-meeting-001"
echo "  granary browse"
echo ""
echo "Checklist: docs/TUI_SMOKE_CHECKLIST.md"
