#!/usr/bin/env bash
# Install the granary CLI binary from a local build directory.
#
# Build the binaries first with scripts/build-granary-binary.sh (writes dist/granary-<os>-<arch>),
# then run this script with GRANARY_INSTALL_FROM_DIR pointing at that directory.
# No binaries are published to GitHub Releases; to run from a source checkout instead,
# use scripts/install-local.sh.
#
# Usage:
#   GRANARY_INSTALL_FROM_DIR=dist bash scripts/install.sh [--help] [--with-daemon] [--install-ffmpeg]
#
# Environment:
#   GRANARY_INSTALL_FROM_DIR=dir   Directory containing granary-darwin-<arch> / granary-linux-x64 (required)
#   GRANARY_INSTALL_DIR=...        Install directory (default: ~/.local/bin)
#
set -euo pipefail

REPO="mallochio/granary"
INSTALL_DIR="${GRANARY_INSTALL_DIR:-$HOME/.local/bin}"
WITH_DAEMON=0
INSTALL_FFMPEG=0

usage() {
  cat <<EOF
Install the granary CLI from locally built binaries.

Usage:
  bash scripts/build-granary-binary.sh
  GRANARY_INSTALL_FROM_DIR=dist bash scripts/install.sh [options]

Options:
  --with-daemon      Run "granary daemon install" after install (macOS)
  --install-ffmpeg   Run "brew install ffmpeg" when brew exists and ffmpeg is missing
  --help             Show this help

Environment:
  GRANARY_INSTALL_FROM_DIR=dir Directory with granary-darwin-<arch> or granary-linux-x64 (required)
  GRANARY_INSTALL_DIR=PATH     Install directory for CLI (default: ~/.local/bin)

To run from a source checkout instead: bash scripts/install-local.sh
EOF
}

for arg in "$@"; do
  case "$arg" in
    --with-daemon) WITH_DAEMON=1 ;;
    --install-ffmpeg) INSTALL_FFMPEG=1 ;;
    --help|-h) usage; exit 0 ;;
    *)
      echo "Unknown option: $arg" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "${EUID:-$(id -u)}" -eq 0 ]]; then
  echo "Do not run as root. Installs to ${INSTALL_DIR} without sudo." >&2
  exit 1
fi

detect_platform() {
  local os arch
  os="$(uname -s)"
  arch="$(uname -m)"
  case "${os}:${arch}" in
    Darwin:arm64) IS_MACOS=1; BINARY_NAME="granary-darwin-arm64" ;;
    Darwin:x86_64) IS_MACOS=1; BINARY_NAME="granary-darwin-x64" ;;
    Linux:x86_64) IS_MACOS=0; BINARY_NAME="granary-linux-x64" ;;
    *)
      echo "Unsupported platform: ${os} ${arch}" >&2
      echo "Supported: macOS arm64/x64, Linux x64" >&2
      exit 1
      ;;
  esac
}

ensure_path() {
  local bin_dir="$INSTALL_DIR"
  case ":$PATH:" in
    *":${bin_dir}:"*) return 0 ;;
  esac
  local line='export PATH="$HOME/.local/bin:$PATH"'
  [[ "$INSTALL_DIR" != "$HOME/.local/bin" ]] && line="export PATH=\"${INSTALL_DIR}:\$PATH\""
  for rc in "$HOME/.zshrc" "$HOME/.bash_profile"; do
    if [[ -f "$rc" ]] && ! grep -qF '.local/bin' "$rc" 2>/dev/null; then
      if [[ "$INSTALL_DIR" == "$HOME/.local/bin" ]]; then
        echo "" >>"$rc"
        echo "# Added by Granary install" >>"$rc"
        echo "$line" >>"$rc"
      fi
    fi
  done
  echo ""
  echo "Add to your current shell:"
  echo "  ${line}"
}

maybe_install_ffmpeg() {
  if [[ "$INSTALL_FFMPEG" -ne 1 ]]; then
    return 0
  fi
  if command -v ffmpeg >/dev/null 2>&1; then
    return 0
  fi
  if ! command -v brew >/dev/null 2>&1; then
    echo "ffmpeg not found and Homebrew is unavailable. Install ffmpeg manually." >&2
    return 0
  fi
  echo "Installing ffmpeg via Homebrew..."
  brew install ffmpeg
}

detect_platform

LOCAL_DIR="${GRANARY_INSTALL_FROM_DIR:-}"
if [[ -z "$LOCAL_DIR" ]]; then
  echo "GRANARY_INSTALL_FROM_DIR is not set. No granary binaries are published to GitHub Releases." >&2
  echo "Build them with: bash scripts/build-granary-binary.sh" >&2
  echo "Then run:        GRANARY_INSTALL_FROM_DIR=dist bash scripts/install.sh" >&2
  echo "Or run from source with: bash scripts/install-local.sh" >&2
  exit 1
fi
if [[ ! -d "$LOCAL_DIR" ]]; then
  echo "GRANARY_INSTALL_FROM_DIR is not a directory: ${LOCAL_DIR}" >&2
  exit 1
fi

BINARY_FILE="$LOCAL_DIR/$BINARY_NAME"
[[ -f "$BINARY_FILE" ]] || { echo "Binary not found: $BINARY_FILE" >&2; exit 1; }
mkdir -p "$INSTALL_DIR"
install -m 755 "$BINARY_FILE" "${INSTALL_DIR}/granary"

GRANARY_BIN="${INSTALL_DIR}/granary"
VERSION_OUT="$("$GRANARY_BIN" version 2>/dev/null || echo "unknown version")"
echo "Installed ${VERSION_OUT} → ${GRANARY_BIN}"
ensure_path

maybe_install_ffmpeg

# Create .env template
if [[ ! -f "$HOME/.granary/.env" ]]; then
  mkdir -p "$HOME/.granary"
  if curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/.env.example" -o "$HOME/.granary/.env" 2>/dev/null; then
    echo "Created ~/.granary/.env from .env.example — edit API keys."
  fi
fi

if [[ "$WITH_DAEMON" -eq 1 && "$IS_MACOS" -eq 1 ]]; then
  "${GRANARY_BIN}" daemon install 2>/dev/null || true
fi

cat <<EOF

Next:
  1. Ensure ${INSTALL_DIR} is on PATH
  2. brew install ffmpeg   # if granary doctor reports missing ffmpeg
  3. Edit ~/.granary/.env with API keys (created from .env.example if missing)
  4. granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
  5. granary daemon install   # optional background agent (macOS)
EOF
