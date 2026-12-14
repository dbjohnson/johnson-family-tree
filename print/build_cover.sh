#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
RAW="$DIR/.cover_raw.pdf"
CMYK="$DIR/.cover_cmyk.pdf"
OUT="$DIR/Johnson_Family_History_Hardcover.pdf"

rsvg-convert -f pdf -o "$RAW" "$DIR/Johnson_Family_History_Hardcover.svg"

# Outline all fonts and convert color space to CMYK for press-ready Mixam hardcover printing
gs -q -o "$CMYK" \
  -sDEVICE=pdfwrite \
  -dNoOutputFonts \
  -dPDFSETTINGS=/prepress \
  -sColorConversionStrategy=CMYK \
  -dProcessColorModel=/DeviceCMYK \
  "$RAW"

# Stamp exact Mixam BleedBox (19.38" x 12.60" for 0.38" 94-page spine) and TrimBox (17.78" x 11.00" inside 0.80" bleed)
python3 - "$CMYK" "$OUT" <<'PY'
import json, os, subprocess, sys, tempfile

src, dst = sys.argv[1], sys.argv[2]
raw = subprocess.check_output(["qpdf", "--json=2", "--json-key=pages", "--json-key=qpdf", src], text=True)
data = json.loads(raw)
objs = data["qpdf"][1]
bleed_box = [0, 0, 1395.36, 907.2]
trim_box = [57.6, 57.6, 1337.76, 849.6]

updated = {}
for p in data["pages"]:
    key = f"obj:{p['object']}"
    val = dict(objs[key]["value"])
    val["/MediaBox"] = bleed_box
    val["/CropBox"] = bleed_box
    val["/BleedBox"] = bleed_box
    val["/TrimBox"] = trim_box
    updated[key] = {"value": val}

with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tf:
    json.dump({"qpdf": [{"jsonversion": 2}, updated]}, tf)
    patch = tf.name

try:
    subprocess.run(["qpdf", src, f"--update-from-json={patch}", dst], check=True)
finally:
    os.unlink(patch)
PY

rm -f "$RAW" "$CMYK"
pdfinfo -box "$OUT" | grep -E "Pages|Page size|MediaBox|BleedBox|TrimBox|File size"
