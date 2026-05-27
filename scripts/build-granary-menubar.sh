#!/usr/bin/env bash
# Build Granary.app with embedded CLI binary.
# Usage: bash scripts/build-granary-menubar.sh [arm64|x64]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ARCH="${1:-$(uname -m)}"
DIST="$ROOT/dist"
APP_NAME="Granary.app"
APP="$DIST/$APP_NAME"
RESOURCES="$APP/Contents/Resources"
VERSION="$(cd "$ROOT" && bun -e 'console.log(require("./package.json").version)')"

mkdir -p "$APP/Contents/MacOS" "$RESOURCES"

bash "$ROOT/scripts/build-app-icon.sh"
cp "$DIST/AppIcon.icns" "$RESOURCES/AppIcon.icns"

# 1. Build CLI binary
echo "Building granary CLI binary ($ARCH)..."
cd "$ROOT"
bun build --compile --minify \
  --target="bun-darwin-$ARCH" \
  src/cli/index.ts \
  --outfile "$RESOURCES/granary"

chmod +x "$RESOURCES/granary"

# 2. Build menubar Swift binary
echo "Building menubar..."
swiftc "$ROOT/macos/GranaryMenubar/main.swift" \
  -o "$APP/Contents/MacOS/GranaryMenubar" \
  -O \
  -framework AppKit \
  -framework Foundation

# 3. Info.plist
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Granary</string>
  <key>CFBundleDisplayName</key><string>Granary</string>
  <key>CFBundleIdentifier</key><string>ai.granary.menubar</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleExecutable</key><string>GranaryMenubar</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>LSUIElement</key><true/>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSMicrophoneUsageDescription</key><string>Granary records meeting audio for transcription.</string>
</dict></plist>
PLIST

if [[ -n "${APPLE_DEVELOPER_IDENTITY:-}" ]]; then
  codesign --force --deep --options runtime --timestamp --sign "$APPLE_DEVELOPER_IDENTITY" "$APP"
else
  codesign --force --deep --sign - "$APP"
fi

echo "Built: $APP"
ls -lh "$APP/Contents/Resources/granary"
ls -lh "$APP/Contents/MacOS/GranaryMenubar"
