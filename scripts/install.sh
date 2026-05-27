#!/usr/bin/env bash
# Install Granary from GitHub Releases (or local dist/ for CI).
#
# macOS: Downloads DMG, installs Granary.app to /Applications.
#        First launch auto-installs `granary` CLI to ~/.local/bin.
# Linux: Downloads CLI binary to ~/.local/bin.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
#   bash scripts/install.sh [--help] [--with-daemon] [--install-ffmpeg]
#
# Environment:
#   GRANARY_VERSION=v0.2.0     Pin release tag (default: latest)
#   GRANARY_INSTALL_DIR=...     Install directory (default: ~/.local/bin)
#   GRANARY_INSTALL_FROM_DIR=dist   Use local artifacts (CI); skip GitHub download
#
set -euo pipefail

REPO="mallochio/granary"
INSTALL_DIR="${GRANARY_INSTALL_DIR:-$HOME/.local/bin}"
WITH_DAEMON=0
INSTALL_FFMPEG=0

usage() {
  cat <<EOF
Install Granary (macOS: DMG + menubar app; Linux: CLI binary).

Usage:
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/scripts/install.sh | bash
  bash scripts/install.sh [options]

Options:
  --with-daemon      Run "granary daemon install" after install (macOS)
  --install-ffmpeg   Run "brew install ffmpeg" when brew exists and ffmpeg is missing
  --help             Show this help

Environment:
  GRANARY_VERSION=v0.2.0       Pin release tag instead of latest
  GRANARY_INSTALL_DIR=PATH     Install directory for CLI (default: ~/.local/bin)
  GRANARY_INSTALL_FROM_DIR=dir Use local release artifacts (CI)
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
    Darwin:*) IS_MACOS=1; ARCH="$arch" ;;
    Linux:x86_64) IS_MACOS=0; ARCH="x64" ;;
    *)
      echo "Unsupported platform: ${os} ${arch}" >&2
      echo "Supported: macOS arm64/x64, Linux x64" >&2
      exit 1
      ;;
  esac
}

resolve_version() {
  if [[ -n "${GRANARY_VERSION:-}" ]]; then
    local v="${GRANARY_VERSION}"
    [[ "$v" != v* ]] && v="v${v}"
    echo "$v"
    return
  fi
  if [[ -n "${GRANARY_INSTALL_FROM_DIR:-}" ]]; then
    if [[ -n "${GITHUB_REF_NAME:-}" ]]; then
      local t="${GITHUB_REF_NAME}"
      [[ "$t" != v* ]] && t="v${t}"
      echo "$t"
      return
    fi
    echo "v0.0.0-local"
    return
  fi
  curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" \
    | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' \
    | head -1
}

download_file() {
  local url="$1" dest="$2"
  curl -fsSL "$url" -o "$dest"
}

verify_checksum() {
  local checksums_file="$1" file_path="$2"
  local file_name line expected actual
  file_name="$(basename "$file_path")"
  line="$(grep " ${file_name}$" "$checksums_file" || true)"
  if [[ -z "$line" ]]; then
    echo "Checksum entry not found for ${file_name}" >&2
    exit 1
  fi
  expected="${line%% *}"
  if command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$file_path" | awk '{print $1}')"
  else
    actual="$(sha256sum "$file_path" | awk '{print $1}')"
  fi
  if [[ "$expected" != "$actual" ]]; then
    echo "Checksum mismatch for ${file_name}" >&2
    exit 1
  fi
}

install_dmg() {
  local dmg_path="$1"
  local mount_point
  mount_point="$(mktemp -d)"

  echo "Mounting DMG..."
  hdiutil attach "$dmg_path" -mountpoint "$mount_point" -nobrowse -quiet

  echo "Installing Granary.app to /Applications..."
  cp -R "$mount_point/Granary.app" /Applications/

  hdiutil detach "$mount_point" -quiet 2>/dev/null || true
  rm -rf "$mount_point"

  # Launch app — it will auto-install CLI to ~/.local/bin on first run
  open -a Granary 2>/dev/null || true
  sleep 2

  echo "Installed Granary.app → /Applications/Granary.app"
}

install_linux_binary() {
  local binary_path="$1"
  mkdir -p "$INSTALL_DIR"
  install -m 755 "$binary_path" "${INSTALL_DIR}/granary"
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
TAG="$(resolve_version)"
WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

if [[ -n "${GRANARY_INSTALL_FROM_DIR:-}" ]]; then
  # Local install (CI)
  LOCAL_DIR="${GRANARY_INSTALL_FROM_DIR}"
  if [[ ! -d "$LOCAL_DIR" ]]; then
    echo "GRANARY_INSTALL_FROM_DIR is not a directory: ${LOCAL_DIR}" >&2
    exit 1
  fi

  if [[ "$IS_MACOS" -eq 1 ]]; then
    # Find DMG in local dir
    DMG_FILE="$(ls "$LOCAL_DIR"/Granary-*.dmg 2>/dev/null | head -1)"
    if [[ -n "$DMG_FILE" ]]; then
      install_dmg "$DMG_FILE"
    else
      echo "No DMG found in ${LOCAL_DIR}, falling back to CLI-only" >&2
      BINARY_FILE="$LOCAL_DIR/granary-darwin-${ARCH}"
      [[ -f "$BINARY_FILE" ]] || { echo "Binary not found: $BINARY_FILE" >&2; exit 1; }
      install_linux_binary "$BINARY_FILE"
    fi
  else
    BINARY_FILE="$LOCAL_DIR/granary-linux-x64"
    [[ -f "$BINARY_FILE" ]] || { echo "Binary not found: $BINARY_FILE" >&2; exit 1; }
    install_linux_binary "$BINARY_FILE"
  fi
else
  # Remote install from GitHub Releases
  BASE_URL="https://github.com/${REPO}/releases/download/${TAG}"
  download_file "${BASE_URL}/checksums.txt" "${WORKDIR}/checksums.txt"

  if [[ "$IS_MACOS" -eq 1 ]]; then
    DMG_NAME="Granary-${TAG#v}.dmg"
    download_file "${BASE_URL}/${DMG_NAME}" "${WORKDIR}/${DMG_NAME}"
    verify_checksum "${WORKDIR}/checksums.txt" "${WORKDIR}/${DMG_NAME}"
    install_dmg "${WORKDIR}/${DMG_NAME}"
  else
    BINARY_NAME="granary-linux-x64.tar.gz"
    download_file "${BASE_URL}/${BINARY_NAME}" "${WORKDIR}/${BINARY_NAME}"
    verify_checksum "${WORKDIR}/checksums.txt" "${WORKDIR}/${BINARY_NAME}"
    tmp="$(mktemp -d)"
    tar -xzf "${WORKDIR}/${BINARY_NAME}" -C "$tmp"
    install_linux_binary "${tmp}/granary-linux-x64"
    rm -rf "$tmp"
  fi
fi

if [[ "$IS_MACOS" -eq 1 ]]; then
  echo ""
  echo "Granary.app installed to /Applications."
  echo "First launch auto-installs 'granary' CLI to ~/.local/bin."
  echo "Reopen the app if CLI was not installed."
else
  GRANARY_BIN="${INSTALL_DIR}/granary"
  VERSION_OUT="$("$GRANARY_BIN" version 2>/dev/null || echo "${TAG}")"
  echo "Installed granary ${VERSION_OUT} → ${GRANARY_BIN}"
  ensure_path
fi

maybe_install_ffmpeg

# Create .env template
if [[ ! -f "$HOME/.granary/.env" ]]; then
  mkdir -p "$HOME/.granary"
  if curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/.env.example" -o "$HOME/.granary/.env" 2>/dev/null; then
    echo "Created ~/.granary/.env from .env.example — edit API keys."
  fi
fi

if [[ "$WITH_DAEMON" -eq 1 && "$IS_MACOS" -eq 1 ]]; then
  "${INSTALL_DIR}/granary" daemon install 2>/dev/null || true
fi

cat <<EOF

Next:
  1. Open Granary from /Applications (macOS) or ensure ${INSTALL_DIR} is on PATH (Linux)
  2. brew install ffmpeg   # if granary doctor reports missing ffmpeg
  3. Edit ~/.granary/.env with API keys (created from .env.example if missing)
  4. granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
  5. granary daemon install   # optional background agent (macOS)
EOF
