// Poster: one A4 landscape sheet per shift type and day, ordered type by type, never A3.
// The sheets are hung up as a matrix (columns = shift types, rows = days). The poster replaces
// the app, so it shows the plan fully and leaves room to write by hand.
//
// Decisions:
// - Header in one line: small logo, vertically centred on the title, type title (20 pt), day and place (13 pt),
//   plan name at the right. Optional QR code (off by default), right-aligned on the table edge, its bottom edge on the baseline of
//   the title. The matrix position ("Column x,
//   Row y") is in the footer, bold, next to the sheet counter.
// - Rows at least 29 pt (about 10 mm). Equal cell padding on all sides.
// - Time column: time, note and comment (at most 3 lines, then an ellipsis) at the top.
//   Person columns: pre-printed nicknames at the top of the cell, free places are empty lines.
// - Nicknames are printed independent of collaborative_mode. Declined participations are not printed.
// - Names: 13 pt, shrink to 9 pt to fit the column, then wrap onto a second line. A single word
//   longer than one line, or a name longer than two lines at 9 pt, ends with an ellipsis.
// - Fixed shifts: note "Fixed", free places grey and hatched. Places beyond the required number
//   are hatched too.
// - Placeholders (0 places): note "placeholder" under the time, every field hatched.
// - Unlimited shifts: note with infinity sign, no hatching, free fields across the whole row. The names fill rows
//   from the left; one full reserve row is always left free (at least two rows).
// - Experience requirements are not printed.

import { formatDate, formatTime, parseDateTime, addMinutes } from '../datetime.js';
import { pick, pickPlain, t } from './common.js';
import { SIZE, MIN_SIZE, PAGE_MARGIN, GRAY, LINE, CELL_PAD } from './tokens.js';
import { eventDay, exportStamp, footer, tableLayout, headCell, participantNames, COL_OVERHEAD } from './parts.js';

const MARGIN = PAGE_MARGIN;
const MAX_COLS = 8;       // person columns per row, more places wrap onto sub-rows
const MIN_ROW = 29;       // outer height, about 10 mm: enough to write by hand, fits a two-line name
const MAX_ROW = 72;
const TABLE_HEIGHT = 480; // usable height for the table on a sheet (A4 landscape)
const HEAD_ROW = 19;       // outer height of the table head row
const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const TIME_WIDTH = 80;    // time column without comments
const TIME_WIDTH_COMMENTS = 112; // wider when comments are printed under the time
const MAX_COMMENT_LINES = 3;
const NAME_SIZE = SIZE.large;
const MIN_NAME_SIZE = 9;  // pre-printed names stay readable from a distance, so above the general minimum
const HEADER_HEIGHT = 30; // sheet header (one line of 20 pt), without QR code
const QR_SIZE = 40;
const CHAR_WIDTH = 0.52;  // average Roboto character width in em
const LINE_FACTOR = 1.2;  // line height in em
const TITLE_BASELINE = 18.7; // baseline of the 20 pt title line from the top of the header (measured)
const ROW_OVERHEAD = 2 * CELL_PAD + LINE; // padding and line of a row

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @param {{lang: string, withQr: boolean}} opts
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildPoster(data, opts, messages, logoSvg) {
    const { lang, withQr } = opts;
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);

    // Declined participations are not printed on the poster.
    const types = (data.shift_types || []).filter((type) => (type.shift_days || []).length > 0);
    const dates = [...new Set(types.flatMap((type) => type.shift_days.map((day) => day.date)))].sort();

    const stampText = exportStamp(data, lang);

    const content = [];
    const pagePositions = []; // matrix position per page, shown in the footer
    types.forEach((type, typeIdx) => {
        type.shift_days.forEach((day) => {
            const { nodes, pages, position } = buildSheet({
                type, day, typeIdx, rowIdx: dates.indexOf(day.date),
                plan, planTitle, lang, multi, messages, withQr, logoSvg,
            });
            if (content.length > 0) nodes[0].pageBreak = 'before';
            content.push(...nodes);
            for (let i = 0; i < pages; i++) pagePositions.push(position);
        });
    });

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.poster') },
        pageSize: 'A4',
        pageOrientation: 'landscape',
        pageMargins: MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, stampText, { docType: t(messages, 'export_pdf.poster'), eventTitle: planTitle, page: ['A4', 'landscape'], pageLabel: (current) => pagePositions[current - 1] || '' }),
        content,
    };
}

/** Number of places printed for a shift (unlimited shifts get free lines for new entries). */
function slotCount(shift, names) {
    if (shift.required === -1) return Math.max(names.length + 2, 4);
    // A placeholder (0 places) still gets one hatched row
    return Math.max(shift.required, names.length, 1);
}

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * Cuts names that cannot sensibly be shown: a single word longer than one line and a whole
 * name longer than two lines at the smallest name size end with an ellipsis.
 */
function shortenName(name, colWidth) {
    const perLine = Math.max(4, Math.floor(colWidth / (CHAR_WIDTH * MIN_NAME_SIZE)));
    const words = name.split(/\s+/).map((word) => cut(word, perLine));
    return cut(words.join(' '), perLine * 2);
}

/** A comment longer than MAX_COMMENT_LINES lines of the time column ends with an ellipsis. */
function shortenComment(comment, colWidth) {
    const perLine = Math.floor(colWidth / (CHAR_WIDTH * MIN_SIZE));
    return cut(comment, perLine * MAX_COMMENT_LINES);
}

/**
 * A pre-printed nickname at the top of its cell. Long names shrink down to MIN_NAME_SIZE
 * and wrap onto a second line if they still do not fit.
 */
function nameCell(rawName, colWidth) {
    if (!rawName) return { text: '' };
    const name = shortenName(rawName, colWidth);
    const size = Math.max(MIN_NAME_SIZE, Math.min(NAME_SIZE, colWidth / (CHAR_WIDTH * name.length)));
    return { text: name, fontSize: size };
}

/**
 * Unavailable places are grey and hatched (diagonal lines), so they stay recognisable on a
 * black and white print. The hatching bleeds over the cell padding up to the cell border.
 */
function hatchedCell(width, height) {
    const w = width + 2 * CELL_PAD;
    const h = height + 2 * CELL_PAD;
    const step = 6;
    const lines = [];
    for (let d = -h; d < w; d += step) {
        const x1 = Math.max(0, d);
        const x2 = Math.min(w, d + h);
        if (x2 > x1) lines.push({ type: 'line', x1, y1: x1 - d, x2, y2: x2 - d, lineWidth: LINE, lineColor: GRAY.line });
    }
    return { canvas: lines, fillColor: GRAY.fill, margin: [-CELL_PAD, -CELL_PAD, -CELL_PAD, -CELL_PAD] };
}

/** Infinity sign (lemniscate) as a vector shape, drawn at the size of the 8 pt note text. */
function infinitySign() {
    const a = 6;
    const points = [];
    for (let i = 0; i <= 40; i++) {
        const th = (i / 40) * 2 * Math.PI;
        const d = 1 + Math.sin(th) ** 2;
        points.push({ x: a + 0.5 + (a * Math.cos(th)) / d, y: 2.2 + (a * Math.sin(th) * Math.cos(th)) / d });
    }
    // Stroke of a symbol: a little stronger than the table lines on purpose.
    return { canvas: [{ type: 'polyline', points, lineWidth: 0.8, lineColor: '#000000' }], width: 16, margin: [0, 2.5, 0, 0] };
}

/** Note under the time. Unlimited shifts get the infinity sign in front of the text. */
function noteNode(note, locked, unlimited) {
    const text = { text: note, fontSize: MIN_SIZE, bold: !!locked };
    return unlimited ? { columns: [infinitySign(), { ...text, width: '*' }], columnGap: 0 } : text;
}

function buildSheet(c) {
    const { type, day, typeIdx, rowIdx, plan, planTitle, lang, multi, messages, withQr, logoSvg } = c;
    const typeTitle = pick(type, 'title', lang, multi);
    const location = pick(type, 'location', lang, multi);
    const dayText = eventDay(plan, day.date, formatDate(day.date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), messages);

    const shifts = day.shifts.map((shift) => {
        const names = participantNames(shift);
        return { shift, names, slots: slotCount(shift, names) };
    });
    const nCols = Math.min(MAX_COLS, Math.max(1, ...shifts.map((s) => s.slots)));
    // An unlimited shift has no hatched fields: its rows are free all the way to the right edge.
    for (const s of shifts) {
        s.unlimited = s.shift.required === -1;
        if (s.unlimited) s.slots = Math.max(2, Math.ceil(s.names.length / nCols) + 1) * nCols;
    }
    const hasComments = shifts.some((s) => pickPlain(s.shift, 'comment', lang, multi));
    const totalRows = shifts.reduce((sum, s) => sum + Math.ceil(s.slots / nCols), 0);
    const baseRow = Math.max(MIN_ROW, Math.min(MAX_ROW, Math.floor((TABLE_HEIGHT - HEAD_ROW) / totalRows)));

    // Fixed widths: with '*' columns one very long word would stretch the table beyond the page.
    const timeWidth = hasComments ? TIME_WIDTH_COMMENTS : TIME_WIDTH;
    const personWidth = (PAGE_WIDTH - MARGIN[0] - MARGIN[2] - timeWidth - (1 + nCols) * COL_OVERHEAD) / nCols;
    const widths = [timeWidth, ...Array(nCols).fill(personWidth)];

    const body = [[headCell(t(messages, 'export_pdf.time')), ...Array.from({ length: nCols }, (_, k) => headCell(String(k + 1)))]];
    const rowHeights = [HEAD_ROW];
    for (const { shift, names, slots, unlimited } of shifts) {
        const start = parseDateTime(shift.start_time);
        const end = addMinutes(start, shift.duration);
        const subRows = Math.ceil(slots / nCols);
        const timeText = formatTime(start, lang) + '–' + formatTime(end, lang);
        // Small note under the time: fixed shifts take no more entries, unlimited ones take any number.
        const note = shift.is_locked
            ? t(messages, 'shift_plans.view.shift_locked')
            : unlimited ? t(messages, 'export_pdf.unlimited')
            : shift.required === 0 ? t(messages, 'export_pdf.placeholder') : '';
        const comment = shortenComment(pickPlain(shift, 'comment', lang, multi), timeWidth);

        // The time column stacks time, note and comment. If that is taller than the rows of the
        // shift, the rows grow.
        const commentLines = comment ? Math.ceil((CHAR_WIDTH * MIN_SIZE * comment.length) / timeWidth) : 0;
        const labelHeight = SIZE.large * LINE_FACTOR + (note ? MIN_SIZE * LINE_FACTOR : 0)
            + commentLines * MIN_SIZE * LINE_FACTOR + ROW_OVERHEAD;
        const rowHeight = Math.max(baseRow, Math.ceil(labelHeight / subRows));

        for (let sub = 0; sub < subRows; sub++) {
            const row = [];
            if (sub === 0) {
                row.push({
                    rowSpan: subRows,
                    stack: [
                        { text: timeText, fontSize: SIZE.large, bold: true },
                        ...(note ? [noteNode(note, shift.is_locked, unlimited)] : []),
                        ...(comment ? [{ text: comment, fontSize: MIN_SIZE }] : []),
                    ],
                });
            } else {
                row.push({});
            }
            for (let k = 0; k < nCols; k++) {
                const slot = sub * nCols + k;
                // Places beyond the required number, and free places of a fixed shift, are not available.
                if (slot >= slots || ((shift.is_locked || shift.required === 0) && !names[slot])) {
                    row.push(hatchedCell(personWidth, rowHeight - ROW_OVERHEAD));
                } else {
                    row.push(nameCell(names[slot], personWidth));
                }
            }
            body.push(row);
            rowHeights.push(rowHeight);
        }
    }

    const position = t(messages, 'export_pdf.column') + ' ' + (typeIdx + 1) + ' · ' + t(messages, 'export_pdf.row') + ' ' + (rowIdx + 1);
    // One header line: logo as high as the title, title, day and place, plan name at the right.
    const headerColumns = [
        ...(logoSvg ? [{ svg: logoSvg, width: 18, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
        {
            width: '*',
            text: [
                { text: typeTitle, bold: true, fontSize: SIZE.title },
                { text: '   ' + dayText, fontSize: SIZE.large },
                location ? { text: '   @ ' + location, fontSize: SIZE.large } : '',
            ],
        },
        { text: planTitle, fontSize: SIZE.large, alignment: 'right', width: 'auto', margin: [14, 6.5, 0, 0] },
    ];
    const hasQr = withQr && plan.token;
    if (hasQr) {
        // The QR code reaches up into the page margin: its bottom edge is the baseline of the title.
        const url = location_origin() + '/plans/' + plan.token;
        headerColumns.push(
            { text: '', width: 10 },
            { qr: url, fit: QR_SIZE, width: QR_SIZE, alignment: 'right', margin: [0, TITLE_BASELINE - qrVisible(url), 0, 0] },
        );
    }

    // Pages the sheet takes: the first one has the header, later ones repeat only the table head row.
    const usable = PAGE_HEIGHT - MARGIN[1] - MARGIN[3];
    let free = usable - HEADER_HEIGHT - HEAD_ROW;
    let pages = 1;
    for (const h of rowHeights.slice(1)) {
        if (h > free) {
            pages++;
            free = usable - HEAD_ROW;
        }
        free -= h;
    }

    const nodes = [
        { columns: headerColumns, margin: [0, 0, 0, 6] },
        {
            table: {
                headerRows: 1,
                dontBreakRows: true,
                widths,
                // pdfmake takes the content height here: padding and line come on top of it.
                heights: (r) => rowHeights[r] - ROW_OVERHEAD,
                body,
            },
            layout: tableLayout,
        },
    ];
    return { nodes, pages, position };
}

/** Drawn height of the QR code: modules (version by length, error level L) times whole points per module. */
function qrVisible(url) {
    const bytes = [17, 32, 53, 78, 106, 134, 154, 192, 230, 271];
    const version = bytes.findIndex((n) => url.length <= n) + 1 || bytes.length;
    const modules = 17 + 4 * version;
    return modules * Math.max(1, Math.floor(QR_SIZE / modules));
}

function location_origin() {
    return window.location.origin;
}
