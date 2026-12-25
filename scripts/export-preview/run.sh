#!/bin/sh
# Renders the PDF layouts with fixed example data (dev tool, needs node, pdftoppm and ImageMagick).
# Usage: ./run.sh [layout[/case] ...]   e.g. ./run.sh open   or   ./run.sh poster/names   (default: all layouts)
# Output: out/<layout>/<case>.pdf and out/<layout>/<case>.png (one overview image of all pages of the case).
# Only the layouts and cases named are re-rendered and replaced; the rest of out/ stays untouched.
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
static="$root/internal/web/static"
work="${TMPDIR:-/tmp}/export-preview.$$"
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT
# The browser modules are ES modules without a package.json, so run copies of them as ESM.
mkdir -p "$work/js"
cp -R "$static/js/export" "$static/js/coordinate" "$static/js/stats" "$static/js/datetime.js" "$static/js/exp-needs.js" "$static/js/timetable-view-layout.js" "$static/js/program.js" "$static/js/shift-overlap.js" "$work/js/"
echo '{"type":"module"}' > "$work/package.json"
cp "$here"/*.mjs "$work/"
cd "$work"
targets=${*:-$(STATIC="$static" node cases.mjs --list | tr ' ' '\n' | cut -d/ -f1 | sort -u)}
for target in $targets; do
  layout=${target%%/*}
  case=; [ "$target" != "$layout" ] && case=${target#*/}
  out="$here/out/$layout"
  mkdir -p "$out"
  if [ -n "$case" ]; then rm -f "$out/$case".*; else rm -f "$out"/*; fi
  STATIC="$static" node cases.mjs "$layout" "$out" $case
  for pdf in "$out"/*.pdf; do
    base=${pdf%.pdf}
    [ -n "$case" ] && [ "$base" != "$out/$case" ] && continue
    rm -f "$work"/page-*.png
    pdftoppm -r 60 -png "$pdf" "$work/page"
    pages=$(ls "$work"/page-*.png | wc -l | tr -d ' ')
    [ "$pages" -gt 3 ] && pages=3
    montage "$work"/page-*.png -tile "${pages}x" -geometry +6+6 -background '#bbbbbb' "$base.png"
  done
done
echo "done: $here/out"
