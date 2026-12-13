# PDF export (pdfmake in the browser)

PDFs are built in the browser with pdfmake (`internal/web/static/vendor/pdfmake/`, loaded lazily). The server only delivers data (`/api/plans/{token}/export?format=json`). Typst is being removed (the old timetable/report still use it until replaced). Concept and catalogue: `prj/pdf-export/konzept.md` (local). Feedback log: `prj/pdf-export/feedback-log.md` (local).

## Structure

- `js/export/common.js` loading, texts, download. One builder per document in `js/export/<name>.js`, a pure function `(data, opts, messages, logo) -> pdfmake document`. No DOM, no Alpine.
- Shared parts (header, footer, table style, tokens) belong in `tokens.js`/`parts.js`, not copied into builders. Extract on the second use.
- `tokens.js` holds the design tokens: four font sizes (`SIZE`: 20, 13, 10, 8), one line width, two grays (`GRAY.fill`, `GRAY.line`). Nothing below 8 pt. No literal font sizes or colours in builders, except the continuous name shrinking between `SIZE.large` and `MIN_SIZE`. `parts.js` holds footer, table layout, head and blocked cells, export stamp.
- Labels come from `export_pdf.*` in `de.json`/`en.json` (chosen export language, not the UI language). Plan texts: `pick(obj, field, lang, multilingual)`.
- Dates and times only through `datetime.js` (floating event time, see `datetime.md`); `exported_at` through `instantInZone`.
- Symbols are drawn as vector shapes or written as text, never as font glyphs (Roboto lacks many).

## Content rules (decided)

- Nicknames are always printed, independent of `collaborative_mode`. Declined participations never. No confidentiality notes in header or footer.
- Poster: one A4 landscape sheet per shift type and day, ordered type by type; matrix position ("Column x, Row y") on every sheet; small logo in the header; QR code optional and off by default; never A3. The poster replaces the app, so it must show the plan fully and leave room to write by hand (rows at least 9 mm).
- Fixed shifts: note "Fixed" and grey free places. Unlimited shifts: note, free fields across the whole row. Experience requirements are not printed on posters.
- Print on laser printers in black and white: colour only reinforces, never carries meaning alone. Use the page well: little empty space, much well-organised information.
- Very long names: shrink to 8 pt, wrap, cut with an ellipsis (`shortenName`). Table columns have fixed widths, `*` columns break on long words.

## Working rules

- Verify layouts with `scripts/export-preview/run.sh [case]` (fixed example cases, writes PDF and PNG to `out/`). Add a case for every new situation. One review pass per layout, no loops.
- Feedback that affects several layouts becomes a rule here and is checked in all layouts.
