#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ARCH="${1:-arm64}"
DIST="$ROOT/dist"
APP="$DIST/Granary.app"
BINARY_NAME="granary-darwin-$ARCH"
VERSION="$(cd "$ROOT" && bun -e 'console.log(require("./package.json").version)')"

mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$DIST/$BINARY_NAME" "$APP/Contents/MacOS/granary"
chmod +x "$APP/Contents/MacOS/granary"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Granary</string>
  <key>CFBundleDisplayName</key><string>Granary</string>
  <key>CFBundleIdentifier</key><string>ai.granary.cli</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleExecutable</key><string>granary</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSMicrophoneUsageDescription</key><string>Granary records meeting audio for transcription.</string>
</dict>
</plist>
PLIST

cat > "$APP/Contents/MacOS/launcher" <<'LAUNCH'
#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"
exec "$DIR/granary" "$@"
LAUNCH
chmod +x "$APP/Contents/MacOS/launcher"

echo "Created $APP"
