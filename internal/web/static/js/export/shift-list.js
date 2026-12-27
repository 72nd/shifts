// Shift list (E8): A4 portrait table of all shifts in chronological order, for organisers (replaces the old report).
//
// Decisions:
// - Header: small logo and title (20 pt) in one line, plan name and period (13 pt) below. No QR code
//   (an organiser's working paper, not a notice), the modal hides the option for this format.
// - Listed: every shift, including locked and unlimited ones and full ones. No shifts: no PDF.
//   Placeholders (0 places) are listed too: grey row, the word instead of bar and count.
// - Option `grouping`: 'time' (default) or 'type' (the function of the former report, kept).
//   'time': one table per day (like E3): column head row and the day as a dark grey bar (logical day as in
//   the data) repeat when a day continues on the next page; the bar is never alone at a page bottom.
//   Within a day by start time, same start by shift type order.
//   'type': one block per shift type in the order of the types (types without shifts are skipped), then per day
//   in date order, within a day by start time. A block starts with a dark grey bar (type title 13 pt bold, place
//   in 10 pt after it), followed by one table per day: white row with the day (13 pt bold, type title at the right
//   so a continued day on the next page still says which type it is), then the column head row. The area column is
//   dropped (the bar says it), its width goes to the names. Each type starts a new group but not a new page.
// - Columns: time, area (title bold, place in 8 pt below), staffing, signed-up names, comment.
//   Staffing: a bar like E3 (filled in proportion; amber from half filled, orange below, red for nobody, black when
//   full; colour only reinforces), below it "filled/required" in bold, a short shift gets "N missing" (plain text),
//   an unlimited shift shows only the number (no bar) and "any number" below, a locked shift gets "locked" below.
//   Locked and full shifts stay in the list. Rows are never split across pages.
// - Names: all nicknames except declined ones, comma separated, independent of collaborative_mode
//   (admin only). A name longer than 30 characters is cut with "…" (fixed column, no word break).
//   All names are printed, a row grows as needed. Not printed: declined participations, experience.
// - Comment: black 8 pt, about 4 lines (estimated from the character count) of the shift comment, then cut with "…".
// - Black and white must work: colour only in the staffing bars; the day bar is dark grey, the head row light grey.
// - Footer on every page: plan title and document type, export time, page.

import { formatDate, formatTime, parseDateTime, addMinutes } from '../datetime.js';
import { pick, pickPlain, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY } from './tokens.js';
import { eventDay, exportStamp, footer, tableLayout, headCell, participantNames, staffBar, COL_OVERHEAD } from './parts.js';

const PAGE_WIDTH = 595.28;
const TIME_WIDTH = 58;
const AREA_WIDTH = 112;
const STAFF_WIDTH = 54;
const BAR_WIDTH = 30;
const COMMENT_WIDTH = 108;
const NAME_COLUMNS = 5;
const AREA_CHAR_WIDTH = 0.62;  // small grey text is wider than the average (measured, see E3)
const MAX_COMMENT_LINES = 4;
const MAX_NAME = 30;

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @param {{lang: string, grouping?: 'time'|'type'}} opts
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildShiftList(data, opts, messages, logoSvg) {
    const { lang } = opts;
    const byType = opts.grouping === 'type';
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);

    const days = new Map();
    const types = []; // per shift type (byType): { type, days: Map(date -> rows) }
    (data.shift_types || []).forEach((type, typeIdx) => {
        const own = new Map();
        (type.shift_days || []).forEach((day) => {
            for (const shift of day.shifts || []) {
                const row = { shift, type, typeIdx, names: participantNames(shift) };
                for (const map of [days, own]) {
                    if (!map.has(day.date)) map.set(day.date, []);
                    map.get(day.date).push(row);
                }
            }
        });
        if (own.size > 0) types.push({ type, days: own });
    });
    const dates = [...days.keys()].sort();
    const ctx = { plan: data.plan, lang, multi, messages };

    const content = [];
    if (dates.length > 0) {
        const period = dates.length === 1
            ? formatDate(dates[0], lang, { day: 'numeric', month: 'long', year: 'numeric' })
            : formatDate(dates[0], lang, sameYear(dates) ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' }) + ' – '
                + formatDate(dates[dates.length - 1], lang, { day: 'numeric', month: 'long', year: 'numeric' });
        content.push(header({ planTitle, period, logoSvg, messages }));
        if (byType) {
            for (const { type, days: own } of types) {
                [...own.keys()].sort().forEach((date, i) => content.push(dayTable(date, own.get(date), { ...ctx, type: i === 0 ? type : null, typeOf: type })));
            }
        } else {
            for (const date of dates) content.push(dayTable(date, days.get(date), ctx));
        }
    }

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.shift_list_doc') },
        pageSize: 'A4',
        pageOrientation: 'portrait',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docType: t(messages, 'export_pdf.shift_list_doc'), eventTitle: planTitle, page: ['A4', 'portrait'],
            pageKey: 'export_pdf.page',
        }),
        content,
    };
}

function header({ planTitle, period, logoSvg, messages }) {
    return {
        stack: [
            {
                columns: [
                    ...(logoSvg ? [{ svg: logoSvg, width: 18, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
                    { text: t(messages, 'export_pdf.shift_list_doc'), bold: true, fontSize: SIZE.title, width: '*' },
                ],
            },
            { text: planTitle + '   ' + period, fontSize: SIZE.large, margin: [0, 4, 0, 0] },
        ],
        margin: [0, 0, 0, 10],
    };
}

function staffing(shift, names, messages) {
    // Placeholder (0 places): the word instead of bar and count, entries from before stay counted
    if (shift.required === 0) {
        return { stack: [{ text: t(messages, 'export_pdf.placeholder'), bold: true }, ...(names.length ? [{ text: names.length + '/0', fontSize: SIZE.small }] : [])] };
    }
    const unlimited = shift.required < 0;
    const lines = [];
    if (!unlimited) lines.push({ ...staffBar(names.length, shift.required, BAR_WIDTH), margin: [0, 2, 0, 2] });
    lines.push({ text: unlimited ? String(names.length) : names.length + '/' + shift.required, bold: true });
    if (unlimited) {
        lines.push({ text: t(messages, 'export_pdf.unlimited'), fontSize: SIZE.small });
    } else if (names.length < shift.required) {
        const missing = shift.required - names.length;
        lines.push({
            text: missing + ' ' + t(messages, missing === 1 ? 'export_pdf.short' : 'export_pdf.short_many'),
            fontSize: SIZE.small,
        });
    }
    if (shift.is_locked) lines.push({ text: t(messages, 'export_pdf.locked'), fontSize: SIZE.small });
    return { stack: lines };
}

const sameYear = (dates) => dates[0].slice(0, 4) === dates[dates.length - 1].slice(0, 4);

/**
 * One table per day. Time grouping: dark day bar, head row. Type grouping (`typeOf` set): optional dark type bar
 * (`type`, only on the first day of a type), white day row with the type title, head row; no area column.
 */
function dayTable(date, rows, { plan, lang, multi, messages, type: barType = null, typeOf = null }) {
    const byType = !!typeOf;
    const colCount = byType ? 4 : 5;
    const namesWidth = PAGE_WIDTH - PAGE_MARGIN[0] - PAGE_MARGIN[2]
        - (TIME_WIDTH + (byType ? 0 : AREA_WIDTH) + STAFF_WIDTH + COMMENT_WIDTH) - (colCount - 1) * COL_OVERHEAD;
    const commentPerLine = Math.floor(COMMENT_WIDTH / (AREA_CHAR_WIDTH * SIZE.small));
    const fill = (n) => Array.from({ length: n }, () => ({}));
    const dayText = eventDay(plan, date, formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), messages);
    const typeTitle = typeOf ? pick(typeOf, 'title', lang, multi) || '–' : '';

    rows.sort((x, y) => x.shift.start_time.localeCompare(y.shift.start_time) || x.typeIdx - y.typeIdx);
    const head = [
        headCell(t(messages, 'export_pdf.time')),
        ...(byType ? [] : [headCell(t(messages, 'export_pdf.area'))]),
        headCell(t(messages, 'export_pdf.occupancy')),
        headCell(t(messages, 'export_pdf.names')),
        headCell(t(messages, 'export_pdf.comment')),
    ];
    const body = [];
    let darkRow = -1;
    if (!byType) {
        darkRow = 0;
        body.push([{ text: dayText, bold: true, fontSize: SIZE.large, colSpan: colCount, color: 'white' }, ...fill(colCount - 1)]);
    } else {
        if (barType) {
            const location = pick(barType, 'location', lang, multi);
            darkRow = 0;
            body.push([{
                text: [{ text: typeTitle, bold: true, fontSize: SIZE.large }, ...(location ? [{ text: '   ' + location }] : [])],
                colSpan: colCount, color: 'white',
            }, ...fill(colCount - 1)]);
        }
        body.push([
            { text: dayText, bold: true, fontSize: SIZE.large, colSpan: colCount - 1 }, ...fill(colCount - 2),
            { text: typeTitle, alignment: 'right', color: GRAY.line, bold: true },
        ]);
    }
    body.push(head);
    const headRow = body.length - 1;

    const greyRows = new Set(); // placeholders
    for (const { shift, type, names } of rows) {
        if (shift.required === 0) greyRows.add(body.length);
        const start = parseDateTime(shift.start_time);
        const end = addMinutes(start, shift.duration);
        const location = pick(type, 'location', lang, multi);
        const comment = cut(pickPlain(shift, 'comment', lang, multi), commentPerLine * MAX_COMMENT_LINES);
        body.push([
            { text: formatTime(start, lang) + '–' + formatTime(end, lang), bold: true },
            ...(byType ? [] : [{
                stack: [
                    { text: pick(type, 'title', lang, multi) || '–', bold: true },
                    ...(location ? [{ text: location, fontSize: SIZE.small }] : []),
                ],
            }]),
            staffing(shift, names, messages),
            { text: names.map((n) => cut(n, MAX_NAME)).join(', ') },
            { text: comment, fontSize: SIZE.small },
        ]);
    }

    return {
        table: {
            headerRows: headRow + 1,
            keepWithHeaderRows: 1,
            dontBreakRows: true,
            widths: byType ? [TIME_WIDTH, STAFF_WIDTH, namesWidth, COMMENT_WIDTH] : [TIME_WIDTH, AREA_WIDTH, STAFF_WIDTH, namesWidth, COMMENT_WIDTH],
            body,
        },
        layout: {
            ...tableLayout,
            fillColor: (row) => (row === darkRow ? GRAY.line : row === headRow || greyRows.has(row) ? GRAY.fill : null),
        },
        margin: [0, 0, 0, byType ? 8 : 10],
    };
}
