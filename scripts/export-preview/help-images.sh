#!/bin/sh
# Renders the example images for the in-app help (first page of the "normal" case in German,
# of the "english" case in English) into internal/web/docs/images/export-<layout>-<lang>.png.
# Usage: ./help-images.sh   (needs the same tools as run.sh)
set -e
here=$(cd "$(dirname "$0")" && pwd)
dest="$here/../../internal/web/docs/images"
layouts="poster open shift-list personal-plan person-list matrix heatmap timeline"
targets=""
for l in $layouts; do targets="$targets $l/normal $l/english"; done
"$here/run.sh" $targets
for l in $layouts; do
  for pair in normal:de english:en; do
    pdftoppm -r 100 -png -f 1 -l 1 -singlefile "$here/out/$l/${pair%%:*}.pdf" "$dest/export-$l-${pair##*:}"
  done
done
echo "done: $dest"
