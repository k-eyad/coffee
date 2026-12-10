#!/usr/bin/env bash
# Regenerates the PNG app icons from the SVG sources in icons/.
# Needs ImageMagick 7 (`magick`) with the librsvg delegate (Fedora: sudo dnf install ImageMagick).
set -euo pipefail
cd "$(dirname "$0")/.."

render() { # <svg> <size> <png>
  magick -background none "$1" -resize "$2x$2" -depth 8 -strip -define png:exclude-chunks=date,time "$3"
}

render icons/icon.svg 192 icons/icon-192.png
render icons/icon.svg 512 icons/icon-512.png
render icons/icon-maskable.svg 512 icons/icon-maskable-512.png
echo "Wrote icons/icon-192.png, icons/icon-512.png, icons/icon-maskable-512.png"
