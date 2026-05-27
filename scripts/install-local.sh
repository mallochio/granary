#!/usr/bin/env bash
# Minimal local installer — symlinks granary CLI into ~/.local/bin.
#
# Usage:
#   bash scripts/install-local.sh
#   bash scripts/install-local.sh --uninstall
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
INSTALL_DIR="${GRANARY_INSTALL_DIR:-$HOME/.local/bin}"
LINK="$INSTALL_DIR/granary"
ENTRY="$REPO_DIR/src/cli/index.ts"

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -f "$LINK"
  echo "Removed $LINK"
  exit 0
fi

# Ensure bun is available
if ! command -v bun &>/dev/null; then
  echo "bun not found. Install: curl -fsSL https://bun.sh/install | bash" >&2
  exit 1
fi

# Install deps
bun install --frozen-lockfile 2>/dev/null || bun install

# Symlink
mkdir -p "$INSTALL_DIR"
ln -sf "$ENTRY" "$LINK"

# Verify
if command -v granary &>/dev/null; then
  echo "Installed: $(granary version)"
else
  echo "Installed $LINK — add to PATH:"
  echo "  export PATH=\"$INSTALL_DIR:\$PATH\""
fi
