# PDF export (pdfmake in the browser)

PDFs are built in the browser with pdfmake (`internal/web/static/vendor/pdfmake/`, loaded lazily). The server only delivers data (`/api/plans/{token}/export?format=json`). Typst has been removed (no server-side PDF tools). Concept and catalogue: `prj/pdf-export/konzept.md` (local). Feedback log: `prj/pdf-export/feedback-log.md` (local).

## Structure

- `js/export/common.js` loading, texts, download. One builder per document in `js/export/<name>.js`, a pure function `(data, opts, messages, logo) -> pdfmake document`. No DOM, no Alpine.
- Shared parts (header, footer, table style, tokens) belong in `tokens.js`/`parts.js`, not copied into builders. Extract on the second use.
- `tokens.js` holds the design tokens: four font sizes (`SIZE`: 20, 13, 10, 8), one hairline width (`LINE`) plus three border widths for marks drawn on canvas (`BORDER.thin`, `.mid`, `.thick`: dashed frames and symbols, double and red frames, midnight line), three grays (`GRAY.fill`, `GRAY.line`, `GRAY.zebra` for table stripes) and one sequential colour scale `SCALE` for value bars. Nothing below 8 pt. No literal font sizes, colours or border widths in builders, except the continuous name shrinking from `SIZE.large` down to 9 pt (pre-printed names stay above the 8 pt minimum). `parts.js` holds footer, table layout, head cell, export stamp. Fixed `widths` in pdfmake exclude padding and line: subtract `COL_OVERHEAD` per column.
- Labels come from `export_pdf.*` in `de.json`/`en.json` (chosen export language, not the UI language). Plan texts: `pick(obj, field, lang, multilingual)`.
- Markdown fields (shift comments) are printed as plain text via `pickPlain()`/`plainText()` in `common.js`: formatting is dropped, list items become "• ", links keep their text.
- Dates and times only through `datetime.js` (floating event time, see `datetime.md`); `exported_at` through `instantInZone`.
- Shift type colours come from `TYPE_COLORS` in `tokens.js` (light tints, black text on them); hatching or text stays the carrier of meaning.
- Participants (no admin login) get only the personal plan, from `GET /api/plans/{token}/personal?name=` (nickname only, case-insensitive; the server returns only that person's shifts and entry, no other names). Client: `js/export/personal-download.js`. All other layouts need the admin export. Extra privacy protection is not wanted (client decision Nr. 41).
- Symbols are drawn as vector shapes or written as text, never as font glyphs (Roboto lacks many).

## Print rules (all layouts)

- Print on laser printers in black and white: colour only reinforces, never carries meaning alone (use hatching or text in addition to grey).
- Use the page well: little empty space, much well-organised information.
- Every page has a footer in three zones, each on one line on every paper size: left "<Layout type> – <event title>" (`docType`, `eventTitle` of `footer()`; the event title is shortened with "…" by a character budget derived from the page width, so pass `page: [pageSize, pageOrientation]`), centre "Seite i/n" (optionally with a bold page label), right "Stand: <date time>". Left and right zones have equal width, so the centre is centred.
- Table columns have fixed widths; `*` columns break on long words.
- What a layout prints (nicknames, declined participations, notes, QR code) and how it looks is decided per layout. Those decisions live in the header comment of its builder file (`js/export/<name>.js`), not in this file. Update that comment with every decision.

## Working rules

- Verify layouts with `scripts/export-preview/run.sh [layout[/case] ...]` (fixed example cases; writes `out/<layout>/<case>.pdf` and one overview `.png` per case with all pages; only the named layouts are re-rendered). Add a case for every new situation. One review pass per layout, no loops.
- The help shows one example image per PDF layout (`internal/web/docs/images/export-<layout>-{de,en}.png`, first page of the cases `normal` and `english`). The export dialog shows the same images as a preview (`preview` in `js/export-modal.js`). After visible layout changes run `scripts/export-preview/help-images.sh` and commit the images.
- Feedback that affects several layouts becomes a rule here and is checked in all layouts.
- After every feedback round: write each point of the client into `prj/pdf-export/feedback-log.md` (number, layout, kind, status) and bring `prj/pdf-export/handover.md` up to date (state, open questions, next step) before the session ends. Both files are local and ignored by git, so the next session reads them from disk.
