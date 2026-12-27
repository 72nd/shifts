// Matrix area x day (E6, with the requirements of E10): A4 or A3 landscape overview "where does it get tight", for the
// coordination. Admin only, no names are printed (so no confidentiality notice). Only offered for plans with
// coordination_enabled (the modal shows a hint otherwise, decision 10 of the concept). The numbers come from the
// coordination model of the browser (coordinate/model.js buildModel, same rules as the coordination page);
// nothing is computed a second time on the server.
//
// Input: the JSON export plus `data.plan.fields` (person fields, for the experience levels) and `data.people`
// (GET /people, for the experience of the assigned people). The export modal adds both; the builder stays pure.
//
// Decisions:
// - Rows = shift types in plan order, columns = logical days (day boundary of the plan, so a shift at 01:00 belongs
//   to the day before). Only days with at least one shift get a column. A type without shifts keeps its row.
//   No shifts at all: the PDF stays empty (the modal shows a message).
// - "Filled" counts assignments ("Einsätze") like the coordination: assigned, or signed up in a shift that is not popular
//   or is locked. Open wishes in popular shifts and declined entries are not filled yet. Per shift at most `required`
//   count (overbooking does not hide a gap in another shift of the cell).
// - Cell (lines with a zero value are left out, so a fully staffed cell is short and gaps stand out):
//   1. filled/required places of the day in bold 10 pt, at the right a star with the number of popular shifts;
//   2. a bar of the filled share (`staffBar`: length, black when full, red outline when empty; amber/orange only
//      reinforce); 3. number of shifts; 4. open places (required minus filled); 5. missing experienced people
//   (sum over shifts of "minimum experienced" minus "present", only with an experience field); 6. unlimited
//   shifts ("any number"), which do not count into the places. If a cell has only unlimited shifts, line 1 is the
//   number of assigned people without a denominator and no bar. "Unlimited" means required < 0 only; a shift with
//   required = 0 is a normal shift with 0 places (counts as a shift, adds 0 places; a cell with 0 places has no bar,
//   so there is no division by zero).
// - Totals: a total column "Gesamt" (sum of the type over ALL days) and a total row (sum of the day over all types),
//   same cell logic (filled/required, bar, counts). Set apart by the grey fill `GRAY.fill` (total row also with a bold
//   label); no new tokens. The total column is the last column of EVERY block (same value in each block, never cut off), so a block
//   has one day column less. The total row sums only the days of its block; its last cell is the grand total. Omitted
//   when redundant: no total column with a single day, no total row with a single type.
// - Row label: colour square of the type (TYPE_COLORS by type position, reinforces only), title in bold, below it the
//   load factor "×1.5" when it is not 1 (the load factor of the type; shift overrides count in the numbers of the
//   cells, not in the label). The load factor is named only here (client decision).
// - Requirements column (E10, no own layout) after the label, only deviations from the standard: popularity setting
//   of the type (star shapes: two = very popular, one = popular; text; "automatic" = decided by interest; "normal" is
//   hidden) and, with an experience field, "at least N from level" (one line per level). Values of the type, not of single
//   shifts. A type without requirements prints nothing; if no type has any, the column is left out completely.
// - Width: label and requirements columns are repeated in every block. Day columns have a fixed width of at least
//   `DAY_MIN` (fonts never shrink; up to 8 types a block is never split across pages). If the days do not fit on one block they are split into blocks stacked under each other,
//   the days spread EVENLY (16 days with 6 day columns per block: 6, 5, 5; the earlier blocks get the extra day). The columns grow up to
//   `DAY_MAX` to use the width, never wider.
// - Paper (modal option, remembered separately per format): A4 or A3, both landscape.
// - Table: head row (dark grey, white text, 10 pt bold) repeated on page breaks, rows never split, zebra stripes.
// - Header: logo, title, plan name; below a grey legend with the star and the bar as vector shapes. Plan day
//   boundary is mentioned in the legend only when it is not midnight. Footer as in the other layouts.
// - Filters of the plan view do not apply (partial data would give wrong sums). QR code: none.

import { formatDate, parseDate } from '../datetime.js';
import { buildModel } from '../coordinate/model.js';
import { pick, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY, INK, TYPE_COLORS, LINE } from './tokens.js';
import { exportStamp, footer, tableLayout, staffBar, COL_OVERHEAD } from './parts.js';

const PAPERS = {
    A4: { size: 'A4', width: 841.89 },
    A3: { size: 'A3', width: 1190.55 },
};
const LABEL_WIDTH = 104;
const REQ_WIDTH = 100;
const DAY_MIN = 66;
const DAY_MAX = 150;
const KEEP_TOGETHER_MAX = 8; // up to this many types a block stays on one page
const SWATCH = 7;
const STAR_SIZE = 8;

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * @param {object} data ExportData of the JSON export with `plan.fields` and `people` added
 * @param {{lang: string, paper: string}} opts paper: 'A4' | 'A3'
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildMatrix(data, opts, messages, logoSvg) {
    const { lang } = opts;
    const paper = PAPERS[opts.paper] || PAPERS.A4;
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);
    const num = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: 2 });
    const tr = (key, params = {}) => Object.entries(params)
        .reduce((text, [k, v]) => text.replace('{' + k + '}', v), t(messages, key));

    // The export groups shifts by day; the model wants the shifts per type.
    const types = (data.shift_types || []).map((type) => ({
        ...type,
        shifts: (type.shift_days || []).flatMap((day) => day.shifts || []),
    }));
    const model = buildModel(plan, types, data.people || []);
    const hasExperience = !!model.experience.field;
    const typeIndex = new Map(types.map((type, i) => [type, i]));

    // Cell sums per type and logical day.
    const cells = new Map(); // "typeIndex|day" -> sums
    const dayKeys = new Set();
    for (const cs of model.shifts.values()) {
        if (cs.placeholder) continue;
        dayKeys.add(cs.day);
        const key = typeIndex.get(cs.type) + '|' + cs.day;
        const cell = cells.get(key) || { shifts: 0, required: 0, filled: 0, open: 0, expOpen: 0, popular: 0, unlimited: 0, assignedUnlimited: 0 };
        cells.set(key, cell);
        cell.shifts++;
        if (cs.popular) cell.popular++;
        if (cs.unlimited) {
            cell.unlimited++;
            cell.assignedUnlimited += cs.assigned.length;
        } else {
            cell.required += cs.required;
            cell.filled += Math.min(cs.assigned.length, cs.required);
            cell.open += cs.open;
        }
        if (cs.expNeed.count > 0) cell.expOpen += Math.max(0, cs.expNeed.count - cs.expNeed.have);
    }
    const days = [...dayKeys].sort();
    const sum = (list) => {
        const parts = list.filter(Boolean);
        if (parts.length === 0) return null;
        const total = { shifts: 0, required: 0, filled: 0, open: 0, expOpen: 0, popular: 0, unlimited: 0, assignedUnlimited: 0 };
        for (const part of parts) for (const k of Object.keys(total)) total[k] += part[k];
        return total;
    };
    const showTotalCol = days.length > 1;
    const showTotalRow = types.length > 1;
    // pdfmake changes the nodes while rendering, so every block builds its own requirement cells.
    const reqCells = () => types.map((type) => requirementsCell(type, model, tr, lang));
    const showReq = reqCells().some((cell) => cell !== null);
    const content = [];

    if (days.length > 0) {
        // Blocks of equal day count, columns as wide as the page allows.
        const rest = paper.width - PAGE_MARGIN[0] - PAGE_MARGIN[2] - (LABEL_WIDTH + COL_OVERHEAD) - (showReq ? REQ_WIDTH + COL_OVERHEAD : 0);
        const totalCols = showTotalCol ? 1 : 0;
        const perBlockMax = Math.max(1, Math.floor(rest / (DAY_MIN + COL_OVERHEAD)) - totalCols);
        const blocks = Math.ceil(days.length / perBlockMax);
        const perBlock = Math.ceil(days.length / blocks); // largest block
        const dayWidth = Math.min(DAY_MAX, Math.floor(rest / (perBlock + totalCols)) - COL_OVERHEAD);
        const blockSize = (b) => Math.floor(days.length / blocks) + (b < days.length % blocks ? 1 : 0);
        const multiYear = new Set(days.map((d) => d.slice(0, 4))).size > 1;

        const dayHead = (key) => {
            const d = parseDate(key);
            const date = formatDate(d, lang, multiYear ? { day: '2-digit', month: '2-digit', year: '2-digit' } : { day: '2-digit', month: '2-digit' });
            return {
                stack: [{ text: formatDate(d, lang, { weekday: 'short' }) }, { text: date }],
                bold: true, fontSize: SIZE.body, color: 'white', alignment: 'center',
            };
        };
        const headText = (text, alignment) => ({ text, bold: true, fontSize: SIZE.body, color: 'white', alignment });

        content.push(header({ planTitle, logoSvg, title: tr('export_pdf.matrix_doc') }));
        content.push(...legend({ tr, boundary: plan.day_boundary_time }));

        for (let b = 0; b < blocks; b++) {
            const from = [...Array(b).keys()].reduce((n, k) => n + blockSize(k), 0);
            const blockDays = days.slice(from, from + blockSize(b));
            const body = [[
                headText(tr('export_pdf.area')),
                ...(showReq ? [headText(tr('export_pdf.matrix_requirements'))] : []),
                ...blockDays.map(dayHead),
                ...(showTotalCol ? [headText(tr('export_pdf.matrix_total'), 'center')] : []),
            ]];
            const reqs = reqCells();
            const typeTotals = types.map((_, i) => sum(days.map((day) => cells.get(i + '|' + day))));
            const total = (cell) => dayCell(cell, dayWidth, tr, hasExperience);
            types.forEach((type, i) => {
                body.push([
                    labelCell(type, i, lang, multi, num),
                    ...(showReq ? [reqs[i] || { text: '' }] : []),
                    ...blockDays.map((day) => dayCell(cells.get(i + '|' + day), dayWidth, tr, hasExperience)),
                    ...(showTotalCol ? [total(typeTotals[i])] : []),
                ]);
            });
            if (showTotalRow) {
                body.push([
                    { text: tr('export_pdf.matrix_total'), bold: true },
                    ...(showReq ? [{ text: '' }] : []),
                    ...blockDays.map((day) => total(sum(types.map((_, i) => cells.get(i + '|' + day))))),
                    ...(showTotalCol ? [total(sum(typeTotals))] : []),
                ]);
            }
            const lastRow = body.length - 1;
            const lastCol = body[0].length - 1;
            content.push({
                table: {
                    headerRows: 1,
                    dontBreakRows: true,
                    widths: [LABEL_WIDTH, ...(showReq ? [REQ_WIDTH] : []), ...blockDays.map(() => dayWidth), ...(showTotalCol ? [dayWidth] : [])],
                    body,
                },
                layout: {
                    ...tableLayout,
                    // Total row and column in the fill grey, so they stand out from the zebra stripes.
                    fillColor: (row, node, col) => {
                        if (row === 0) return GRAY.line;
                        return (showTotalRow && row === lastRow) || (showTotalCol && col === lastCol) ? GRAY.fill : row % 2 === 0 ? GRAY.zebra : null;
                    },
                },
                unbreakable: types.length <= KEEP_TOGETHER_MAX,
                margin: [0, 0, 0, b < blocks - 1 ? 12 : 0],
            });
        }
    }

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.matrix_doc') },
        pageSize: paper.size,
        pageOrientation: 'landscape',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docType: t(messages, 'export_pdf.matrix_doc'), eventTitle: planTitle, page: [paper.size, 'landscape'],
        }),
        content,
    };
}

function header({ planTitle, logoSvg, title }) {
    return {
        columns: [
            ...(logoSvg ? [{ svg: logoSvg, width: 18, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
            { text: title, bold: true, fontSize: SIZE.title, width: '*' },
            { text: planTitle, fontSize: SIZE.large, alignment: 'right', width: 'auto', margin: [0, 6, 0, 0] },
        ],
        margin: [0, 0, 0, 8],
    };
}

function legend({ tr, boundary }) {
    const style = { fontSize: SIZE.small, color: GRAY.line };
    const parts = [tr('export_pdf.matrix_legend')];
    if (boundary && boundary !== '00:00') parts.push(tr('export_pdf.matrix_day_boundary', { time: boundary }));
    return [
        { text: parts.join(' '), ...style, margin: [0, -2, 0, 2] },
        {
            columns: [
                { canvas: star(true), width: STAR_SIZE + 3 },
                { text: tr('export_pdf.matrix_legend_star'), ...style, width: 'auto', noWrap: true },
                { text: '', width: 16 },
                { ...staffBar(1, 2, 28), width: 32 },
                { text: tr('export_pdf.matrix_legend_bar'), ...style, width: '*' },
            ],
            margin: [0, 0, 0, 6],
        },
    ];
}

/** Five-pointed star as vector shape, filled or only an outline. */
function star(filled, x0 = 0, y0 = 0) {
    const c = STAR_SIZE / 2;
    const points = [];
    for (let i = 0; i < 10; i++) {
        const radius = i % 2 === 0 ? c : c * 0.42;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        points.push({ x: x0 + c + radius * Math.cos(angle), y: y0 + c + 0.5 + radius * Math.sin(angle) });
    }
    return [{ type: 'polyline', closePath: true, points, lineWidth: LINE, lineColor: INK, color: filled ? INK : null }];
}

/** Colour square, title and load factor of a shift type. */
function labelCell(type, index, lang, multi, num) {
    const factor = type.load_factor ?? 1;
    const swatch = [{ type: 'rect', x: 0, y: 2, w: SWATCH, h: SWATCH, color: TYPE_COLORS[index % TYPE_COLORS.length], lineColor: INK, lineWidth: LINE }];
    const lines = [{ text: cut(pick(type, 'title', lang, multi), 40), bold: true }];
    if (factor !== 1) lines.push({ text: '×' + num.format(factor), fontSize: SIZE.small, color: GRAY.line });
    return {
        columns: [{ canvas: swatch, width: SWATCH + 3 }, { stack: lines, width: '*' }],
        columnGap: 0,
    };
}

/** Requirements of the type that deviate from the standard (popularity, minimum of experienced people), or null. */
function requirementsCell(type, model, tr, lang) {
    const small = { fontSize: SIZE.small };
    const popularity = type.popularity || 'auto';
    const stars = popularity === 'very_popular' ? 2 : popularity === 'popular' ? 1 : 0;
    const lines = [];
    if (popularity !== 'normal') {
        lines.push({
            columns: [
                ...(stars ? [{ canvas: [...star(true), ...(stars > 1 ? star(true, STAR_SIZE + 1) : [])], width: stars * (STAR_SIZE + 1) + 1 }] : []),
                { text: tr('export_pdf.matrix_pop_' + popularity), width: '*', ...small },
            ],
            columnGap: 0,
        });
    }
    // From the lowest level up, as the levels are listed
    for (const level of model.experience.field ? model.experience.options : []) {
        const need = (type.exp_needs || []).find((n) => n.level === level.id);
        if (!need || !(need.count > 0)) continue;
        const label = pick({ l_de: level.de, l_en: level.en }, 'l', lang, true);
        lines.push({ text: tr('export_pdf.matrix_exp_min', { count: need.count, level: label }), ...small });
    }
    return lines.length ? { stack: lines } : null;
}

/** Cell of one type on one day (see the header comment). */
function dayCell(cell, width, tr, hasExperience) {
    if (!cell) return { text: '–', alignment: 'center', color: GRAY.line };
    const small = { fontSize: SIZE.small };
    const limited = cell.shifts - cell.unlimited;
    const lines = [{
        columns: [
            { text: limited > 0 ? cell.filled + '/' + cell.required : String(cell.assignedUnlimited), bold: true, width: '*' },
            ...(cell.popular > 0 ? [
                { canvas: star(true), width: STAR_SIZE + 2, margin: [0, 1, 0, 0] },
                { text: String(cell.popular), width: 'auto', ...small, margin: [0, 2, 0, 0] },
            ] : []),
        ],
        columnGap: 0,
    }];
    if (limited > 0 && cell.required > 0) lines.push({ ...staffBar(cell.filled, cell.required, width), margin: [0, 1, 0, 1] });
    lines.push({ text: tr(cell.shifts === 1 ? 'export_pdf.matrix_shifts_one' : 'export_pdf.matrix_shifts_many', { count: cell.shifts }), ...small });
    if (cell.open > 0) lines.push({ text: tr('export_pdf.matrix_open', { count: cell.open }), ...small, bold: true });
    if (hasExperience && cell.expOpen > 0) lines.push({ text: tr('export_pdf.matrix_exp_open', { count: cell.expOpen }), ...small, bold: true });
    if (cell.unlimited > 0) lines.push({ text: tr('export_pdf.matrix_unlimited', { count: cell.unlimited }), ...small });
    return { stack: lines };
}
