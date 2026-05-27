#!/usr/bin/env bash
# Build a colorful Granary app icon (.icns) from a generated SVG.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
ICONSET="$DIST/AppIcon.iconset"
SVG="$DIST/AppIcon.svg"
ICNS="$DIST/AppIcon.icns"

mkdir -p "$DIST"
rm -rf "$ICONSET"
mkdir -p "$ICONSET"

cat > "$SVG" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3f7a5c"/>
      <stop offset="100%" stop-color="#204333"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f3dc8a"/>
      <stop offset="100%" stop-color="#d9aa45"/>
    </linearGradient>
  </defs>
  <rect x="64" y="64" width="896" height="896" rx="220" fill="url(#bg)"/>
  <rect x="64" y="64" width="896" height="896" rx="220" fill="none" stroke="#f5edd5" stroke-opacity="0.14" stroke-width="8"/>
  <g transform="translate(512 530)">
    <path d="M-8 250 C 6 70, 18 -80, 36 -250" fill="none" stroke="#f5e7bf" stroke-width="34" stroke-linecap="round"/>
    <g fill="url(#gold)">
      <ellipse cx="94" cy="-172" rx="92" ry="42" transform="rotate(30 94 -172)"/>
      <ellipse cx="124" cy="-88" rx="92" ry="42" transform="rotate(24 124 -88)"/>
      <ellipse cx="138" cy="2" rx="92" ry="42" transform="rotate(18 138 2)"/>
      <ellipse cx="130" cy="94" rx="92" ry="42" transform="rotate(12 130 94)"/>
      <ellipse cx="-88" cy="-126" rx="92" ry="42" transform="rotate(-30 -88 -126)"/>
      <ellipse cx="-122" cy="-42" rx="92" ry="42" transform="rotate(-24 -122 -42)"/>
      <ellipse cx="-140" cy="48" rx="92" ry="42" transform="rotate(-18 -140 48)"/>
      <ellipse cx="-136" cy="140" rx="92" ry="42" transform="rotate(-12 -136 140)"/>
    </g>
    <g fill="#f9f0d4" fill-opacity="0.45">
      <ellipse cx="94" cy="-172" rx="42" ry="16" transform="rotate(30 94 -172) translate(-8 -8)"/>
      <ellipse cx="124" cy="-88" rx="42" ry="16" transform="rotate(24 124 -88) translate(-8 -8)"/>
      <ellipse cx="138" cy="2" rx="42" ry="16" transform="rotate(18 138 2) translate(-8 -8)"/>
      <ellipse cx="130" cy="94" rx="42" ry="16" transform="rotate(12 130 94) translate(-8 -8)"/>
      <ellipse cx="-88" cy="-126" rx="42" ry="16" transform="rotate(-30 -88 -126) translate(8 -8)"/>
      <ellipse cx="-122" cy="-42" rx="42" ry="16" transform="rotate(-24 -122 -42) translate(8 -8)"/>
      <ellipse cx="-140" cy="48" rx="42" ry="16" transform="rotate(-18 -140 48) translate(8 -8)"/>
      <ellipse cx="-136" cy="140" rx="42" ry="16" transform="rotate(-12 -136 140) translate(8 -8)"/>
    </g>
  </g>
</svg>
SVG

MASTER_PNG="$DIST/AppIcon-master.png"
rm -f "$MASTER_PNG" "$SVG".png
qlmanage -t -s 1024 -o "$DIST" "$SVG" >/dev/null 2>&1
mv "$SVG".png "$MASTER_PNG"

render() {
  local size="$1"
  local out="$2"
  cp "$MASTER_PNG" "$out"
  sips -z "$size" "$size" "$out" >/dev/null
}

render 16 "$ICONSET/icon_16x16.png"
render 32 "$ICONSET/icon_16x16@2x.png"
render 32 "$ICONSET/icon_32x32.png"
render 64 "$ICONSET/icon_32x32@2x.png"
render 128 "$ICONSET/icon_128x128.png"
render 256 "$ICONSET/icon_128x128@2x.png"
render 256 "$ICONSET/icon_256x256.png"
render 512 "$ICONSET/icon_256x256@2x.png"
render 512 "$ICONSET/icon_512x512.png"
render 1024 "$ICONSET/icon_512x512@2x.png"

iconutil -c icns "$ICONSET" -o "$ICNS"
echo "Built: $ICNS"
