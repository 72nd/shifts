// Poster: one A4 landscape sheet per shift type and day, ordered type by type.
// The sheets are hung up as a matrix (columns = shift types, rows = days), so every
// sheet shows its matrix position. Signed-up nicknames are pre-printed, free places are
// empty write lines for pen entries.

import { formatDate, formatTime, parseDateTime, addMinutes } from '../datetime.js';
import { pick, t } from './common.js';
import { SIZE, MIN_SIZE, GRAY, PAGE_MARGIN } from './tokens.js';
import { exportStamp, footer, tableLayout, headCell, blockedCell, COL_OVERHEAD } from './parts.js';

const MARGIN = PAGE_MARGIN;
const MAX_COLS = 8;     // person columns per row, more places wrap onto sub-rows
const MIN_ROW = 26;     // about 9 mm: enough to write by hand
const MAX_ROW = 72;
const TABLE_HEIGHT = 480; // usable height for the table on a sheet (A4 landscape)
const PAGE_WIDTH = 841.89;
const NAME_SIZE = SIZE.large;
const MIN_NAME_SIZE = MIN_SIZE;
const CHAR_WIDTH = 0.52; // average Roboto character width in em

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

    // Declined participations are never printed.
    const types = (data.shift_types || []).filter((type) => (type.shift_days || []).length > 0);
    const dates = [...new Set(types.flatMap((type) => type.shift_days.map((day) => day.date)))].sort();

    const stampText = exportStamp(data, lang);

    const content = [];
    types.forEach((type, typeIdx) => {
        type.shift_days.forEach((day) => {
            const sheet = buildSheet({
                type, day, typeIdx, rowIdx: dates.indexOf(day.date),
                plan, planTitle, lang, multi, messages, withQr, logoSvg,
            });
            if (content.length > 0) sheet[0].pageBreak = 'before';
            content.push(...sheet);
        });
    });

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.poster') },
        pageSize: 'A4',
        pageOrientation: 'landscape',
        pageMargins: MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, stampText, { legendKey: 'export_pdf.legend_blocked' }),
        content,
    };
}

function participantNames(shift) {
    return (shift.participants || []).filter((p) => p.status !== 'declined').map((p) => p.name);
}

/** Number of places printed for a shift (unlimited shifts get free lines for new entries). */
function slotCount(shift, names) {
    if (shift.required === -1) return Math.max(names.length + 2, 4);
    return Math.max(shift.required, names.length);
}

/**
 * Cuts names that cannot sensibly be shown: a single word longer than one line and a whole
 * name longer than two lines at the smallest size end with an ellipsis.
 */
function shortenName(name, colWidth) {
    const perLine = Math.max(4, Math.floor(colWidth / (CHAR_WIDTH * MIN_NAME_SIZE)));
    const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
    const words = name.split(/\s+/).map((word) => cut(word, perLine));
    return cut(words.join(' '), perLine * 2);
}

/**
 * A pre-printed nickname, bottom aligned like text on a line. Long names shrink down to
 * MIN_NAME_SIZE and wrap onto a second line if they still do not fit.
 */
function nameCell(rawName, colWidth, rowHeight) {
    if (!rawName) return { text: '' };
    const name = shortenName(rawName, colWidth);
    const size = Math.max(MIN_NAME_SIZE, Math.min(NAME_SIZE, colWidth / (CHAR_WIDTH * name.length)));
    const lines = Math.ceil((CHAR_WIDTH * size * name.length) / colWidth);
    return { text: name, fontSize: size, margin: [2, Math.max(1, rowHeight - 5 - lines * size * 1.2), 0, 0] };
}

function buildSheet(c) {
    const { type, day, typeIdx, rowIdx, plan, planTitle, lang, multi, messages, withQr, logoSvg } = c;
    const typeTitle = pick(type, 'title', lang, multi);
    const location = pick(type, 'location', lang, multi);
    const dayText = formatDate(day.date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const shifts = day.shifts.map((shift) => {
        const names = participantNames(shift);
        return { shift, names, slots: slotCount(shift, names) };
    });
    const nCols = Math.min(MAX_COLS, Math.max(1, ...shifts.map((s) => s.slots)));
    // An unlimited shift has no grey fields: its rows are free all the way to the right edge.
    for (const s of shifts) {
        s.unlimited = s.shift.required === -1;
        if (s.unlimited) s.slots = Math.ceil(s.slots / nCols) * nCols;
    }
    const hasComments = shifts.some((s) => pick(s.shift, 'comment', lang, multi));
    const totalRows = shifts.reduce((sum, s) => sum + Math.ceil(s.slots / nCols), 0);
    const rowHeight = Math.max(MIN_ROW, Math.min(MAX_ROW, Math.floor((TABLE_HEIGHT - 14) / totalRows)));
    const labelCols = hasComments ? 2 : 1;
    const colWidth = (PAGE_WIDTH - MARGIN[0] - MARGIN[2] - (hasComments ? 188 : 78)) / nCols - 6;

    const head = [headCell(t(messages, 'export_pdf.time'))];
    if (hasComments) head.push(headCell(t(messages, 'export_pdf.comment')));
    for (let k = 1; k <= nCols; k++) head.push(headCell(String(k)));

    const body = [head];
    for (const { shift, names, slots, unlimited } of shifts) {
        const start = parseDateTime(shift.start_time);
        const end = addMinutes(start, shift.duration);
        const subRows = Math.ceil(slots / nCols);
        const timeText = formatTime(start, lang) + '–' + formatTime(end, lang);
        // Small note under the time: fixed shifts take no more entries, unlimited ones take any number.
        const note = shift.is_locked
            ? t(messages, 'shift_plans.view.shift_locked')
            : unlimited ? t(messages, 'export_pdf.unlimited') : '';
        const noteHeight = note ? 11 : 0;
        const comment = pick(shift, 'comment', lang, multi);

        for (let sub = 0; sub < subRows; sub++) {
            const row = [];
            if (sub === 0) {
                row.push({
                    rowSpan: subRows,
                    margin: [0, Math.max(1, (rowHeight * subRows - 14 - noteHeight) / 2), 0, 0],
                    stack: [
                        { text: timeText, fontSize: SIZE.large, bold: true },
                        ...(note ? [{ text: note, fontSize: MIN_SIZE, bold: !!shift.is_locked }] : []),
                    ],
                });
                if (hasComments) row.push({ text: comment, fontSize: MIN_SIZE, rowSpan: subRows, margin: [0, 3, 0, 0] });
            } else {
                for (let i = 0; i < labelCols; i++) row.push({});
            }
            for (let k = 0; k < nCols; k++) {
                const slot = sub * nCols + k;
                // Places beyond the required number, and free places of a fixed shift, are not available.
                if (slot >= slots || (shift.is_locked && !names[slot])) {
                    row.push(blockedCell());
                } else {
                    row.push(nameCell(names[slot], colWidth, rowHeight));
                }
            }
            body.push(row);
        }
    }

    // Fixed widths: with '*' columns one very long word would stretch the table beyond the page.
    const widths = hasComments ? [78, 110] : [78];
    const personWidth = (PAGE_WIDTH - MARGIN[0] - MARGIN[2] - widths.reduce((a, b) => a + b, 0)
        - (widths.length + nCols) * COL_OVERHEAD) / nCols;
    for (let k = 0; k < nCols; k++) widths.push(personWidth);

    const position = t(messages, 'export_pdf.column') + ' ' + (typeIdx + 1) + ' · ' + t(messages, 'export_pdf.row') + ' ' + (rowIdx + 1);
    const headerColumns = [
        logoSvg ? { svg: logoSvg, width: 22, margin: [0, 2, 8, 0] } : { text: '', width: 0 },
        {
            width: '*',
            stack: [
                { text: planTitle, fontSize: SIZE.small, color: GRAY.line },
                {
                    text: [
                        { text: typeTitle, bold: true, fontSize: SIZE.title },
                        { text: '   ' + dayText, fontSize: SIZE.large },
                        location ? { text: '   @ ' + location, fontSize: SIZE.small, color: GRAY.line } : '',
                    ],
                },
            ],
        },
        { text: position, fontSize: SIZE.small, alignment: 'right', width: 'auto' },
    ];
    if (withQr && plan.token) {
        headerColumns.push({ qr: location_origin() + '/plans/' + plan.token, fit: 40, width: 40, margin: [8, 0, 0, 0] });
    }

    return [
        { columns: headerColumns, margin: [0, 0, 0, 6] },
        {
            table: {
                headerRows: 1,
                dontBreakRows: true,
                widths,
                heights: (r) => (r === 0 ? 14 : rowHeight),
                body,
            },
            layout: tableLayout,
        },
    ];
}

function location_origin() {
    return window.location.origin;
}
