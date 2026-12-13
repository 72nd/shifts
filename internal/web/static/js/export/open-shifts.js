// Open shifts call (E3): A4 portrait notice "we still need people" for a pin board or a chat.
// Lists only shifts that can still take sign-ups, grouped by day.
//
// Decisions:
// - Header: small logo and title (20 pt) in one line, plan name and period (13 pt) below at the left edge.
//   QR code to the plan at the right with a short caption; on by default, because the sheet is meant to get people to sign up.
// - Listed: shifts with a fixed number of places and at least one free place. Not listed: unlimited
//   shifts (never "open"), locked shifts (no sign-ups possible), full shifts. No open shifts: no PDF.
// - One table per day, the day as a grey bar on top, then the column heads. Rows by start time,
//   same start by shift type order. Day as in the data (logical day), not the calendar date of the start.
// - Columns: time, area (title bold, place and comment in 8 pt below, comment at most 2 lines),
//   missing places, bar with "signed up/required", signed-up nicknames in one comma separated line.
// - Footer on every page: plan title and document type, export time, page.
// - Head row of each table light grey, the day bar dark grey with white text. Missing places in
//   the same bold 10 pt as time and area.
// - Level as shape, text and colour: the bar is filled in proportion and coloured amber (at least
//   half filled), orange (less) or red (nobody, empty bar with a thicker outline); colour only
//   reinforces. A shift nobody has signed up for gets a circle with a slash after the missing number. Legend in one line below the header.
//   Nicknames that do not fit into three lines are cut at a name and counted as "+N".
// - Nicknames are printed independent of collaborative_mode. Declined participations and
//   experience requirements are not printed.

import { formatDate, formatTime, parseDateTime, addMinutes } from '../datetime.js';
import { pick, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY, LINE, ALERT } from './tokens.js';
import { exportStamp, footer, tableLayout, headCell, participantNames, COL_OVERHEAD } from './parts.js';

const PAGE_WIDTH = 595.28;
const TIME_WIDTH = 66;
const AREA_WIDTH = 140;
const MISSING_WIDTH = 40;
const BAR_WIDTH = 34;
const SIGN_WIDTH = 13;    // width of the "nobody signed up" sign including its gap
const FILLED_WIDTH = 66;
const QR_SIZE = 56;
const CHAR_WIDTH = 0.52;  // average Roboto character width in em
const AREA_CHAR_WIDTH = 0.62; // small grey text in the area column is wider than the average (measured)
const MAX_COMMENT_LINES = 2;

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @param {{lang: string, withQr: boolean}} opts
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildOpenShifts(data, opts, messages, logoSvg) {
    const { lang, withQr } = opts;
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);

    // Open shifts per day, in the order of the shift types.
    const days = new Map();
    (data.shift_types || []).forEach((type, typeIdx) => {
        (type.shift_days || []).forEach((day) => {
            for (const shift of day.shifts || []) {
                const names = participantNames(shift);
                if (shift.required <= 0 || shift.is_locked || names.length >= shift.required) continue;
                if (!days.has(day.date)) days.set(day.date, []);
                days.get(day.date).push({ shift, type, typeIdx, names });
            }
        });
    });
    const dates = [...days.keys()].sort();

    const content = [];
    if (dates.length > 0) {
        const period = dates.length === 1
            ? formatDate(dates[0], lang, { day: 'numeric', month: 'long', year: 'numeric' })
            : formatDate(dates[0], lang, { day: 'numeric', month: 'long' }) + ' – '
                + formatDate(dates[dates.length - 1], lang, { day: 'numeric', month: 'long', year: 'numeric' });
        content.push(header({ plan, planTitle, period, withQr, logoSvg, messages }));
        content.push({
            columns: [
                { canvas: emptySign(), width: SIGN_WIDTH, margin: [0, 0.5, 0, 0] },
                { text: t(messages, 'export_pdf.open_legend'), fontSize: SIZE.small, color: GRAY.line, width: '*' },
            ],
            margin: [0, -4, 0, 8],
        });
        for (const date of dates) {
            const rows = days.get(date).sort((a, b) =>
                a.shift.start_time.localeCompare(b.shift.start_time) || a.typeIdx - b.typeIdx);
            content.push(dayTable(date, rows, { lang, multi, messages }));
        }
    }

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.open_title') },
        pageSize: 'A4',
        pageOrientation: 'portrait',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docTitle: planTitle + ' – ' + t(messages, 'export_pdf.open_doc'),
            pageKey: 'export_pdf.page',
        }),
        content,
    };
}

function header({ plan, planTitle, period, withQr, logoSvg, messages }) {
    // Logo and title in one line, the plan name and period below at the left edge.
    const columns = [
        {
            width: '*',
            stack: [
                {
                    columns: [
                        ...(logoSvg ? [{ svg: logoSvg, width: 18, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
                        { text: t(messages, 'export_pdf.open_title'), bold: true, fontSize: SIZE.title, width: '*' },
                    ],
                },
                { text: planTitle + '   ' + period, fontSize: SIZE.large, margin: [0, 4, 0, 0] },
            ],
        },
    ];
    if (withQr && plan.token) {
        columns.push({
            width: QR_SIZE + 8,
            stack: [
                { qr: window.location.origin + '/plans/' + plan.token, fit: QR_SIZE, alignment: 'center' },
                { text: t(messages, 'export_pdf.open_qr'), fontSize: SIZE.small, alignment: 'center' },
            ],
        });
    }
    return { columns, margin: [0, 0, 0, 10] };
}

/** Colour of a bar by how empty the shift is (reinforcement only). */
function alertColor(share) {
    if (share === 0) return ALERT.high;
    return share < 0.5 ? ALERT.mid : ALERT.low;
}

/** "Nobody signed up": circle with a slash (empty set), drawn as a vector shape. */
function emptySign() {
    const r = 4;
    return [
        { type: 'ellipse', x: r + 0.5, y: r + 0.5, color: null, lineWidth: 1, lineColor: ALERT.high, r1: r, r2: r },
        { type: 'line', x1: 1.5, y1: 2 * r - 0.5, x2: 2 * r - 0.5, y2: 1.5, lineWidth: 1, lineColor: ALERT.high },
    ];
}

/** Bar of the filled share, drawn as vector shapes. */
function bar(filled, required) {
    const share = Math.min(1, filled / required);
    const color = alertColor(share);
    return {
        canvas: [
            { type: 'rect', x: 0, y: 0, w: BAR_WIDTH, h: 7, lineWidth: share === 0 ? 1 : LINE, lineColor: color },
            ...(share > 0 ? [{ type: 'rect', x: 0, y: 0, w: BAR_WIDTH * share, h: 7, color }] : []),
        ],
        width: BAR_WIDTH + 3,
        margin: [0, 3, 0, 0],
    };
}

/** Names in one comma separated text; names that do not fit into `max` characters are counted as "+N". */
function nameList(names, max) {
    const shown = [];
    let length = 0;
    for (const name of names) {
        const short = cut(name, 30);
        if (shown.length > 0 && length + short.length + 2 > max - 5) break;
        shown.push(short);
        length += short.length + 2;
    }
    const rest = names.length - shown.length;
    return shown.join(', ') + (rest > 0 ? ' +' + rest : '');
}

function dayTable(date, rows, { lang, multi, messages }) {
    const dayText = formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const namesWidth = PAGE_WIDTH - PAGE_MARGIN[0] - PAGE_MARGIN[2]
        - (TIME_WIDTH + AREA_WIDTH + MISSING_WIDTH + FILLED_WIDTH) - 5 * COL_OVERHEAD;
    const perLine = Math.floor(namesWidth / (CHAR_WIDTH * SIZE.body));
    const areaPerLine = Math.floor(AREA_WIDTH / (AREA_CHAR_WIDTH * SIZE.small));

    const body = [
        [{ text: dayText, bold: true, fontSize: SIZE.large, colSpan: 5, color: 'white' }, {}, {}, {}, {}],
        [
            headCell(t(messages, 'export_pdf.time')),
            headCell(t(messages, 'export_pdf.area')),
            headCell(t(messages, 'export_pdf.missing')),
            headCell(t(messages, 'export_pdf.filled')),
            headCell(t(messages, 'export_pdf.signed_up')),
        ],
    ];
    for (const { shift, type, names } of rows) {
        const start = parseDateTime(shift.start_time);
        const end = addMinutes(start, shift.duration);
        const location = pick(type, 'location', lang, multi);
        const comment = cut(pick(shift, 'comment', lang, multi), areaPerLine * MAX_COMMENT_LINES);
        const missing = shift.required - names.length;
        body.push([
            { text: formatTime(start, lang) + '–' + formatTime(end, lang), bold: true },
            {
                stack: [
                    { text: pick(type, 'title', lang, multi), bold: true },
                    ...(location ? [{ text: location, fontSize: SIZE.small }] : []),
                    ...(comment ? [{ text: comment, fontSize: SIZE.small, color: GRAY.line }] : []),
                ],
            },
            {
                columns: [
                    { text: String(missing), bold: true, width: 'auto' },
                    ...(names.length === 0 ? [{ canvas: emptySign(), width: SIGN_WIDTH, margin: [4, 1.5, 0, 0] }] : []),
                ],
                columnGap: 0,
            },
            {
                columns: [bar(names.length, shift.required), { text: names.length + '/' + shift.required, fontSize: SIZE.small, width: '*' }],
                columnGap: 0,
            },
            { text: nameList(names, perLine * 3) },
        ]);
    }

    return {
        table: {
            headerRows: 2,
            keepWithHeaderRows: 1, // no day heading alone at the bottom of a page
            dontBreakRows: true,
            widths: [TIME_WIDTH, AREA_WIDTH, MISSING_WIDTH, FILLED_WIDTH, namesWidth],
            body,
        },
        layout: { ...tableLayout, fillColor: (row) => (row === 0 ? GRAY.line : row === 1 ? GRAY.fill : null) },
        margin: [0, 0, 0, 10],
    };
}
