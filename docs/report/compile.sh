#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
typst compile \
  --root ../.. \
  --font-path "/Applications/Microsoft Word.app/Contents/Resources/DFonts" \
  main.typ \
  Excuse-Podium-V3-SDA-Report.pdf
ls -lh Excuse-Podium-V3-SDA-Report.pdf
