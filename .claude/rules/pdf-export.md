# PDF export (pdfmake in the browser)

PDFs are built in the browser with pdfmake (`internal/web/static/vendor/pdfmake/`, loaded lazily). The server only delivers data (`/api/plans/{token}/export?format=json`). Typst is being removed (the old timetable/report still use it until replaced). Concept and catalogue: `prj/pdf-export/konzept.md` (local). Feedback log: `prj/pdf-export/feedback-log.md` (local).

## Structure

- `js/export/common.js` loading, texts, download. One builder per document in `js/export/<name>.js`, a pure function `(data, opts, messages, logo) -> pdfmake document`. No DOM, no Alpine.
- Shared parts (header, footer, table style, tokens) belong in `tokens.js`/`parts.js`, not copied into builders. Extract on the second use.
- `tokens.js` holds the design tokens: four font sizes (`SIZE`: 20, 13, 10, 8), one line width, two grays (`GRAY.fill`, `GRAY.line`). Nothing below 8 pt. No literal font sizes or colours in builders, except the continuous name shrinking from `SIZE.large` down to 9 pt (pre-printed names stay above the 8 pt minimum). `parts.js` holds footer, table layout, head cell, export stamp. Fixed `widths` in pdfmake exclude padding and line: subtract `COL_OVERHEAD` per column.
- Labels come from `export_pdf.*` in `de.json`/`en.json` (chosen export language, not the UI language). Plan texts: `pick(obj, field, lang, multilingual)`.
- Dates and times only through `datetime.js` (floating event time, see `datetime.md`); `exported_at` through `instantInZone`.
- Symbols are drawn as vector shapes or written as text, never as font glyphs (Roboto lacks many).

## Print rules (all layouts)

- Print on laser printers in black and white: colour only reinforces, never carries meaning alone (use hatching or text in addition to grey).
- Use the page well: little empty space, much well-organised information.
- Every page has a footer saying which document it is and for which event (`docTitle` of `footer()`, e.g. "Summer fest – Poster"), plus export time and page counter.
- Table columns have fixed widths; `*` columns break on long words.
- What a layout prints (nicknames, declined participations, notes, QR code) and how it looks is decided per layout. Those decisions live in the header comment of its builder file (`js/export/<name>.js`), not in this file. Update that comment with every decision.

## Working rules

- Verify layouts with `scripts/export-preview/run.sh [layout[/case] ...]` (fixed example cases; writes `out/<layout>/<case>.pdf` and one overview `.png` per case with all pages; only the named layouts are re-rendered). Add a case for every new situation. One review pass per layout, no loops.
- Feedback that affects several layouts becomes a rule here and is checked in all layouts.
- After every feedback round: write each point of the client into `prj/pdf-export/feedback-log.md` (number, layout, kind, status) and bring `prj/pdf-export/handover.md` up to date (state, open questions, next step) before the session ends. Both files are local and ignored by git, so the next session reads them from disk.
