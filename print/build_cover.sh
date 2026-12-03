#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
RAW="$DIR/.cover_raw.pdf"
rsvg-convert -f pdf -o "$RAW" "$DIR/Johnson_Family_History_Hardcover.svg"
gs -q -o "$DIR/Johnson_Family_History_Hardcover.pdf" \
  -sDEVICE=pdfwrite -dNoOutputFonts -dPDFSETTINGS=/prepress "$RAW"
rm -f "$RAW"
pdfinfo "$DIR/Johnson_Family_History_Hardcover.pdf" | grep -E "Pages|Page size|File size"
