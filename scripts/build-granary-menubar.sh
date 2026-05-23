#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/GranaryMenubar.app"
mkdir -p "$OUT/Contents/MacOS"

swiftc "$ROOT/macos/GranaryMenubar/main.swift" \
  -o "$OUT/Contents/MacOS/GranaryMenubar" \
  -framework AppKit \
  -framework Foundation

cat > "$OUT/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>GranaryMenubar</string>
  <key>CFBundleIdentifier</key><string>ai.granary.menubar</string>
  <key>CFBundleExecutable</key><string>GranaryMenubar</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
</dict></plist>
PLIST

echo "Created $OUT"
