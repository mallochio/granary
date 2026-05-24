#!/usr/bin/env bash
# Install Granary from GitHub Releases (or local dist/ for CI).
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
#   bash scripts/install.sh [--help] [--cli-only] [--with-daemon] [--install-ffmpeg]
#
# Environment:
#   GRANARY_VERSION=v0.2.0     Pin release tag (default: latest)
#   GRANARY_INSTALL_DIR=...     Install directory (default: ~/.local/bin)
#   GRANARY_INSTALL_FROM_DIR=dist   Use local artifacts (CI); skip GitHub download
#
set -euo pipefail

REPO="mallochio/granary"
INSTALL_DIR="${GRANARY_INSTALL_DIR:-$HOME/.local/bin}"
CLI_ONLY=0
WITH_DAEMON=0
INSTALL_FFMPEG=0

usage() {
  cat <<EOF
Install Granary CLI (and macOS menubar app by default).

Usage:
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/scripts/install.sh | bash
  bash scripts/install.sh [options]

Options:
  --cli-only         Skip GranaryMenubar.app (macOS only)
  --with-daemon      Run "granary daemon install" after install (macOS)
  --install-ffmpeg   Run "brew install ffmpeg" when brew exists and ffmpeg is missing
  --help             Show this help

Environment:
  GRANARY_VERSION=v0.2.0       Pin release tag instead of latest
  GRANARY_INSTALL_DIR=PATH     Install directory (default: ~/.local/bin)
  GRANARY_INSTALL_FROM_DIR=dir Use local release artifacts (CI)
EOF
}

for arg in "$@"; do
  case "$arg" in
    --cli-only) CLI_ONLY=1 ;;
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
    Darwin:arm64) BINARY_ARCHIVE="granary-macos-arm64.tar.gz" ;;
    Darwin:x86_64) BINARY_ARCHIVE="granary-macos-x64.tar.gz" ;;
    Linux:x86_64) BINARY_ARCHIVE="granary-linux-x64.tar.gz" ;;
    *)
      echo "Unsupported platform: ${os} ${arch}" >&2
      echo "Supported: macOS arm64/x64, Linux x64" >&2
      exit 1
      ;;
  esac
  IS_MACOS=0
  [[ "$os" == "Darwin" ]] && IS_MACOS=1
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
  local checksums_file="$1" archive_path="$2"
  local archive_name line expected actual
  archive_name="$(basename "$archive_path")"
  line="$(grep " ${archive_name}$" "$checksums_file" || true)"
  if [[ -z "$line" ]]; then
    echo "Checksum entry not found for ${archive_name}" >&2
    exit 1
  fi
  expected="${line%% *}"
  if command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$archive_path" | awk '{print $1}')"
  else
    actual="$(sha256sum "$archive_path" | awk '{print $1}')"
  fi
  if [[ "$expected" != "$actual" ]]; then
    echo "Checksum mismatch for ${archive_name}" >&2
    exit 1
  fi
}

install_binary_from_archive() {
  local archive_path="$1" tmp
  tmp="$(mktemp -d)"
  tar -xzf "$archive_path" -C "$tmp"
  local bin_name="${BINARY_ARCHIVE%.tar.gz}"
  mkdir -p "$INSTALL_DIR"
  install -m 755 "${tmp}/${bin_name}" "${INSTALL_DIR}/granary"
  rm -rf "$tmp"
}

install_binary_direct() {
  local bin_path="$1"
  mkdir -p "$INSTALL_DIR"
  install -m 755 "$bin_path" "${INSTALL_DIR}/granary"
}

install_menubar_from_archive() {
  local archive_path="$1" tmp
  tmp="$(mktemp -d)"
  tar -xzf "$archive_path" -C "$tmp"
  rm -rf "/Applications/GranaryMenubar.app"
  mv "${tmp}/GranaryMenubar.app" "/Applications/GranaryMenubar.app"
  rm -rf "$tmp"
}

install_menubar_direct() {
  local app_path="$1"
  rm -rf "/Applications/GranaryMenubar.app"
  cp -R "$app_path" "/Applications/GranaryMenubar.app"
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
  LOCAL_DIR="${GRANARY_INSTALL_FROM_DIR}"
  if [[ ! -d "$LOCAL_DIR" ]]; then
    echo "GRANARY_INSTALL_FROM_DIR is not a directory: ${LOCAL_DIR}" >&2
    exit 1
  fi
  CHECKSUMS="${LOCAL_DIR}/checksums.txt"
  if [[ -f "${LOCAL_DIR}/${BINARY_ARCHIVE}" ]]; then
    cp "${LOCAL_DIR}/${BINARY_ARCHIVE}" "${WORKDIR}/${BINARY_ARCHIVE}"
    if [[ -f "$CHECKSUMS" ]]; then
      verify_checksum "$CHECKSUMS" "${WORKDIR}/${BINARY_ARCHIVE}"
    fi
    install_binary_from_archive "${WORKDIR}/${BINARY_ARCHIVE}"
  elif [[ -f "${LOCAL_DIR}/${BINARY_ARCHIVE%.tar.gz}" ]]; then
    install_binary_direct "${LOCAL_DIR}/${BINARY_ARCHIVE%.tar.gz}"
  else
    echo "Local binary not found: ${LOCAL_DIR}/${BINARY_ARCHIVE}" >&2
    exit 1
  fi
  if [[ "$IS_MACOS" -eq 1 && "$CLI_ONLY" -eq 0 ]]; then
    if [[ -f "${LOCAL_DIR}/GranaryMenubar-macos.tar.gz" ]]; then
      cp "${LOCAL_DIR}/GranaryMenubar-macos.tar.gz" "${WORKDIR}/GranaryMenubar-macos.tar.gz"
      if [[ -f "$CHECKSUMS" ]]; then
        verify_checksum "$CHECKSUMS" "${WORKDIR}/GranaryMenubar-macos.tar.gz"
      fi
      install_menubar_from_archive "${WORKDIR}/GranaryMenubar-macos.tar.gz"
    elif [[ -d "${LOCAL_DIR}/GranaryMenubar.app" ]]; then
      install_menubar_direct "${LOCAL_DIR}/GranaryMenubar.app"
    else
      echo "Local menubar not found in ${LOCAL_DIR}" >&2
      exit 1
    fi
  fi
else
  BASE_URL="https://github.com/${REPO}/releases/download/${TAG}"
  download_file "${BASE_URL}/checksums.txt" "${WORKDIR}/checksums.txt"
  download_file "${BASE_URL}/${BINARY_ARCHIVE}" "${WORKDIR}/${BINARY_ARCHIVE}"
  verify_checksum "${WORKDIR}/checksums.txt" "${WORKDIR}/${BINARY_ARCHIVE}"
  install_binary_from_archive "${WORKDIR}/${BINARY_ARCHIVE}"

  if [[ "$IS_MACOS" -eq 1 && "$CLI_ONLY" -eq 0 ]]; then
    MENUBAR_ARCHIVE="GranaryMenubar-macos.tar.gz"
    download_file "${BASE_URL}/${MENUBAR_ARCHIVE}" "${WORKDIR}/${MENUBAR_ARCHIVE}"
    verify_checksum "${WORKDIR}/checksums.txt" "${WORKDIR}/${MENUBAR_ARCHIVE}"
    install_menubar_from_archive "${WORKDIR}/${MENUBAR_ARCHIVE}"
  fi
fi

GRANARY_BIN="${INSTALL_DIR}/granary"
VERSION_OUT="$("$GRANARY_BIN" version 2>/dev/null || echo "${TAG}")"

echo "Installed granary ${VERSION_OUT} → ${GRANARY_BIN}"
if [[ "$IS_MACOS" -eq 1 && "$CLI_ONLY" -eq 0 ]]; then
  echo "Installed GranaryMenubar → /Applications/GranaryMenubar.app"
  open -a GranaryMenubar 2>/dev/null || true
fi

ensure_path
maybe_install_ffmpeg

"$GRANARY_BIN" doctor || true

if [[ "$WITH_DAEMON" -eq 1 ]]; then
  if [[ "$IS_MACOS" -eq 1 ]]; then
    "$GRANARY_BIN" daemon install
  else
    echo "--with-daemon is macOS-only; run: granary daemon run" >&2
  fi
fi

if [[ ! -f "$HOME/.granary/.env" ]]; then
  mkdir -p "$HOME/.granary"
  if curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/.env.example" -o "$HOME/.granary/.env" 2>/dev/null; then
    echo "Created ~/.granary/.env from .env.example — edit API keys."
  fi
fi

cat <<EOF

Next:
  1. Ensure ${INSTALL_DIR} is on your PATH (restart terminal if ~/.zshrc was updated)
  2. brew install ffmpeg   # if granary doctor reports missing ffmpeg
  3. Edit ~/.granary/.env with API keys (created from .env.example if missing)
  4. granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
  5. granary daemon install   # optional background agent (macOS)
EOF
