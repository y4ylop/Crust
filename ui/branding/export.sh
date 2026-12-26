#!/usr/bin/env bash
# Export the native window icons from the same artwork used on Home.
set -euo pipefail
cd "$(dirname "$0")"
for size in 16 32 48 64 128 256 512 1024; do
    inkscape ../crust.svg -w "$size" -o "icon$size.png"
done
inkscape private.svg -w 256 -o private.png
