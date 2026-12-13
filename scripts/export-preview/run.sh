#!/bin/sh
# Renders the PDF layouts with fixed example data to PDF and PNG (dev tool, needs node and pdftoppm).
# Usage: ./run.sh [case ...]   (default: all cases of cases.mjs)   Output: ./out/<case>.pdf and <case>-N.png
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
static="$root/internal/web/static"
work="${TMPDIR:-/tmp}/export-preview.$$"
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT
# The browser modules are ES modules without a package.json, so run copies of them as ESM.
mkdir -p "$work/js" "$here/out"
rm -f "$here/out"/*  # no stale pages from earlier runs
cp -R "$static/js/export" "$static/js/datetime.js" "$work/js/"
echo '{"type":"module"}' > "$work/package.json"
cp "$here/cases.mjs" "$work/"
cd "$work"
[ $# -gt 0 ] && echo 'note: out/ cleared, only the given cases are rendered'
cases=${*:-$(STATIC="$static" node cases.mjs --list)}
for c in $cases; do
  STATIC="$static" node cases.mjs "$c" "$here/out/$c.pdf"
  [ -f "$here/out/$c.pdf" ] && pdftoppm -r 60 -png "$here/out/$c.pdf" "$here/out/$c"
done
echo "done: $here/out"
