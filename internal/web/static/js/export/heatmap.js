// Occupancy heatmap (E7): A4 or A3 landscape, one block per day, one row per shift type, one cell per time slot.
// Coordination printout for organisers (admin only, only offered for plans with coordination enabled; the modal
// shows a hint otherwise). No names, no confidentiality note, no QR code.
//
// Unlimited means required < 0 only; required = 0 is a placeholder (grey cell, no number, counts nowhere).
//
// Geometry (day offsets, grid span, slots, overlap) comes from `timegrid.js`, shared with the later timeline (E9).
//
// Decisions:
// - Header (first page): logo, title (20 pt), plan name and period (13 pt), then the legend. Footer as in the
//   other layouts.
// - One block per day (logical day as in the export data, day boundary honoured). A block is a dark grey day bar
//   (13 pt bold, white), the hour axis and one row per shift type; it is never split across pages when it fits on
//   one page, so several days share a page. Days of the plan without any shift get the bar and one line "no shifts".
// - Rows: only the shift types that have shifts on that day, in the order of the types. Label: type title (bold,
//   cut with "…"), a fixed label column.
// - Columns: time slots. Each day has its own axis: from the first start to the last end, rounded to full hours,
//   at least 6 hours (a night shift simply extends the day past midnight; a shift is cut at the end of the logical
//   day). The slot length is chosen automatically: 60 min if all starts and ends lie on full hours, else 30, else 15.
//   A cell is at most 60 pt wide, so short days do not stretch. The hour labels sit above the slots ("08:00", or only
//   "08" when the cell is narrow). The midnight edge of a slot has a thick black left border.
// - Cell = all shifts of the type that run during the slot (overlap of at least one minute). Overlapping shifts of
//   one type add up. Number "filled/required" (filled = sign-ups that are not declined, shift by shift) is printed
//   if the cell is at least 6 mm (17 pt) wide. Coverage = sum of min(filled, required) / sum of required, so a full
//   shift cannot hide a gap in a parallel one.
// - Coding (black and white: shape and number carry the meaning, colour reinforces):
//   no shift: light grey, no number. Nobody (0 %): white, thick red inner frame ("critical"), number.
//   Partial: whole cell in one of three blue steps of `SCALE` (coverage up to 1/3, 2/3, more) with a small gauge at the
//   left edge (outline, filled from the bottom up to the coverage); the number stays on a flat background. Dark steps
//   get white number and gauge. Full: solid dark `SCALE` step, white number, no gauge. Overbooked (every place taken,
//   at least one shift beyond its need): orange `OVER` fill and double black frame; the number stays plain
//   "filled/required" (e.g. 6/5), no "+". Mixed cell (one shift overbooked, another has gaps): looks like a partial cell
//   (blue step, gauge); the number counts only places actually covered (sum of min(filled, required)), so the gaps stay
//   readable, and a small orange square with black outline in the bottom right corner says "an overbooking is hidden
//   here". The orange fill is the one signal for "overbooked"; the marker is the same colour in small.
//   Only unlimited shifts (no need): white, dashed frame, infinity sign (vector) and the number of sign-ups; shifts
//   without need in a cell with limited shifts are ignored. Locked shift in the slot: small padlock (vector) top right.
// - Symbols are vector shapes (infinity, padlock), no font glyphs.
// - Tokens only (sizes, grays, scales); the legend uses the same drawing code as the cells.
// - No shift in the plan: the PDF stays empty (the modal shows a message).

import { formatDate, formatTime } from '../datetime.js';
import { boundaryMinutes } from '../stats/compute.js';
import { pick, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY, LINE, BORDER, INK, PAPER, ALERT, SCALE, OVER } from './tokens.js';
import { eventDay, exportStamp, footer, tableLayout, participantNames, planDays, periodText, infinity, padlock } from './parts.js';
import { shiftOffsets, gridSpan, gridStep, gridSlots, slotItems, clockDate, isMidnight } from './timegrid.js';

const PAPERS = {
    A4: { size: 'A4', width: 841.89, height: 595.28, label: 110 },
    A3: { size: 'A3', width: 1190.55, height: 841.89, label: 150 },
};
const ROW_H = 28;
const MAX_CELL = 60;
const MIN_NUMBER_WIDTH = 17; // 6 mm
const MIN_SPAN = 360;
const DARK_FROM = 2 / 3; // partial cells above this coverage are dark: white text
const LOCK_MIN_WIDTH = 9;
const DASH = { length: 2, space: 2 };

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @param {{lang: string, paper?: 'A4'|'A3'}} opts
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildHeatmap(data, opts, messages, logoSvg) {
    const { lang } = opts;
    const paper = PAPERS[opts.paper] || PAPERS.A4;
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);
    const boundary = boundaryMinutes(plan.day_boundary_time);
    const contentWidth = paper.width - PAGE_MARGIN[0] - PAGE_MARGIN[2];
    const pageHeight = paper.height - PAGE_MARGIN[1] - PAGE_MARGIN[3];

    // day -> rows per shift type
    const byDay = new Map();
    (data.shift_types || []).forEach((type, typeIdx) => {
        for (const day of type.shift_days || []) {
            const items = (day.shifts || []).map((shift) => ({ shift, filled: participantNames(shift).length, ...shiftOffsets(shift, day.date, boundary) }));
            if (!items.length) continue;
            if (!byDay.has(day.date)) byDay.set(day.date, []);
            byDay.get(day.date).push({ type, typeIdx, items });
        }
    });

    const content = [];
    if (byDay.size > 0) {
        const dates = planDays(plan, [...byDay.keys()]);
        content.push(header({ planTitle, period: periodText(dates, lang), logoSvg, messages }));
        content.push(legend(messages));
        for (const date of dates) {
            content.push(dayBlock(date, byDay.get(date) || [], { plan: data.plan, lang, multi, messages, boundary, paper, contentWidth, pageHeight }));
        }
    }

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.heatmap_doc') },
        pageSize: paper.size,
        pageOrientation: 'landscape',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docType: t(messages, 'export_pdf.heatmap_doc'), eventTitle: planTitle, page: [paper.size, 'landscape'],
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
                    { text: t(messages, 'export_pdf.heatmap_doc'), bold: true, fontSize: SIZE.title, width: '*' },
                ],
            },
            { text: planTitle + '   ' + period, fontSize: SIZE.large, margin: [0, 4, 0, 0] },
        ],
        margin: [0, 0, 0, 6],
    };
}

// ---- cells ----

/** State of a slot from the shifts of one type running in it: `running` = items { shift, filled }. */
function classify(running) {
    if (!running.length) return { kind: 'none' };
    // Placeholders (0 places) count nowhere; alone in a slot they show as a grey cell
    running = running.filter((r) => r.shift.required !== 0);
    if (!running.length) return { kind: 'placeholder' };
    const locked = running.some((r) => r.shift.is_locked);
    const limited = running.filter((r) => r.shift.required >= 0);
    if (!limited.length) return { kind: 'unlimited', count: running.reduce((sum, r) => sum + r.filled, 0), locked };
    const need = limited.reduce((sum, r) => sum + r.shift.required, 0);
    const filled = limited.reduce((sum, r) => sum + r.filled, 0);
    const covered = limited.reduce((sum, r) => sum + Math.min(r.filled, r.shift.required), 0);
    const over = limited.some((r) => r.filled > r.shift.required);
    const kind = covered === 0 ? 'empty' : covered < need ? 'partial' : over ? 'over' : 'full';
    // Number: plain filled/need; in a mixed cell (gaps and an overbooked shift) covered/need, so the gaps stay visible
    return { kind, ratio: covered / need, filled: kind === 'partial' ? covered : filled, need, over, locked };
}

const isDark = (c) => c.kind === 'full' || (c.kind === 'partial' && c.ratio > DARK_FROM);

const rect = (x, y, w, h, o) => ({ type: 'rect', x, y, w, h, ...o });

/** Canvas items of one cell of size w x h. */
function cellShapes(c, w, h) {
    const frame = { color: null, lineWidth: LINE, lineColor: GRAY.line };
    const items = [];
    switch (c.kind) {
        case 'none':
            items.push(rect(0, 0, w, h, { color: GRAY.zebra, lineWidth: LINE, lineColor: GRAY.line }));
            break;
        case 'placeholder':
            items.push(rect(0, 0, w, h, { color: GRAY.fill, lineWidth: LINE, lineColor: GRAY.line }));
            break;
        case 'empty':
            items.push(rect(0, 0, w, h, { color: PAPER }), rect(0, 0, w, h, frame),
                rect(BORDER.mid, BORDER.mid, w - 2 * BORDER.mid, h - 2 * BORDER.mid, { color: null, lineWidth: BORDER.mid, lineColor: ALERT.high }));
            break;
        case 'partial': {
            // whole cell in the step colour (number stays readable), a gauge at the left edge shows the share
            const step = c.ratio <= 1 / 3 ? 0 : c.ratio <= 2 / 3 ? 1 : 2;
            const ink = isDark(c) ? PAPER : INK;
            const gauge = h - 6;
            items.push(rect(0, 0, w, h, { color: SCALE[step], lineWidth: LINE, lineColor: GRAY.line }),
                rect(2, 3, 3, gauge, { color: SCALE[step], lineWidth: LINE, lineColor: ink }),
                rect(2, 3 + gauge * (1 - c.ratio), 3, gauge * c.ratio, { color: ink }));
            // mixed cell: one shift is overbooked while another has gaps, marked by a small orange square (bottom right)
            if (c.over && w >= 12) items.push(rect(w - 8, h - 8, 6, 6, { color: OVER[0], lineWidth: BORDER.thin, lineColor: INK }));
            break;
        }
        case 'full':
            items.push(rect(0, 0, w, h, { color: SCALE[3], lineWidth: LINE, lineColor: GRAY.line }));
            break;
        case 'over':
            items.push(rect(0, 0, w, h, { color: OVER[0] }), rect(BORDER.mid / 2, BORDER.mid / 2, w - BORDER.mid, h - BORDER.mid, { color: null, lineWidth: BORDER.mid, lineColor: INK }),
                rect(3, 3, w - 6, h - 6, { color: null, lineWidth: LINE, lineColor: INK }));
            break;
        case 'unlimited':
            items.push(rect(0, 0, w, h, { color: PAPER }), rect(0.5, 0.5, w - 1, h - 1, { color: null, lineWidth: BORDER.thin, lineColor: INK, dash: DASH }));
            break;
        default:
            break;
    }
    return items;
}

/** The unlimited sign and the number side by side (number only if the cell is wide enough). */
function unlimitedMark(c, w, h) {
    const numberWidth = String(c.count).length * 4.6;
    const wide = w >= MIN_NUMBER_WIDTH + 8;
    const cx = wide ? (w - numberWidth - 2) / 2 : w / 2;
    return { shapes: infinity(cx, h / 2, INK), textX: cx + 8.5 };
}

/** Table cell column of width `w`: canvas plus the number as text laid over it. */
function cell(c, w, { midnight = false } = {}) {
    const dark = isDark(c);
    const ink = dark ? PAPER : INK;
    const shapes = cellShapes(c, w, ROW_H);
    const stack = [];
    let text = '';
    let textX = 0;
    let textWidth = w;
    let align = 'center';
    if (c.kind === 'unlimited') {
        const mark = unlimitedMark(c, w, ROW_H);
        shapes.push(...mark.shapes);
        if (w >= MIN_NUMBER_WIDTH + 8) { text = String(c.count); textX = mark.textX; textWidth = w - mark.textX; align = 'left'; }
    } else if (c.kind !== 'none' && c.kind !== 'placeholder' && w >= MIN_NUMBER_WIDTH) {
        text = c.filled + '/' + c.need;
        if (c.kind === 'partial') { textX = 5; textWidth = w - 5; }
    }
    if (c.locked && w >= LOCK_MIN_WIDTH) shapes.push(...padlock(w - 7, 1.5, ink));
    if (midnight) shapes.push({ type: 'line', x1: 0, y1: 0, x2: 0, y2: ROW_H, lineWidth: BORDER.thick, lineColor: INK });
    stack.push({ canvas: shapes, width: w, height: ROW_H });
    if (text) {
        stack.push({
            text, color: ink, fontSize: SIZE.small, bold: c.kind === 'empty' || c.kind === 'full', alignment: align, noWrap: true,
            relativePosition: { x: textX, y: (ROW_H - 9.4) / 2 + (c.kind === 'unlimited' ? 0 : 2.7) - ROW_H }, width: textWidth,
        });
    }
    return { width: w, stack };
}

// ---- legend ----

function legend(messages) {
    const w = 18;
    const h = 12;
    const items = [
        [[{ kind: 'none' }], 'heatmap_none'],
        [[{ kind: 'empty' }], 'heatmap_empty'],
        [[{ kind: 'partial', ratio: 0.3 }, { kind: 'partial', ratio: 0.5 }, { kind: 'partial', ratio: 0.8 }], 'heatmap_partial'],
        [[{ kind: 'full' }], 'heatmap_full'],
        [[{ kind: 'over' }], 'heatmap_over'],
        [[{ kind: 'partial', ratio: 0.5, over: true }], 'heatmap_mixed'],
        [[{ kind: 'unlimited' }], 'unlimited'],
        [[{ kind: 'placeholder' }], 'placeholder'],
    ];
    const columns = [];
    for (const [cells, key] of items) {
        cells.forEach((c) => columns.push({ canvas: [...cellShapes(c, w, h), ...(c.kind === 'unlimited' ? infinity(w / 2, h / 2, INK) : [])], width: w }));
        columns.push({ text: t(messages, 'export_pdf.' + key), width: 'auto', fontSize: SIZE.small, margin: [0, 1, 6, 0], noWrap: true });
    }
    columns.push({ canvas: [rect(0, 0, w, h, { color: PAPER, lineWidth: LINE, lineColor: GRAY.line }), ...padlock(6.5, 2.5, INK)], width: w });
    columns.push({ text: t(messages, 'export_pdf.locked'), width: 'auto', fontSize: SIZE.small, margin: [0, 1, 0, 0], noWrap: true });
    return {
        stack: [
            { columns, columnGap: 3 },
            { text: t(messages, 'export_pdf.heatmap_cell'), fontSize: SIZE.small, color: GRAY.line, margin: [0, 3, 0, 0] },
        ],
        margin: [0, 0, 0, 10],
    };
}

// ---- day block ----

function dayBlock(date, rows, { plan, lang, multi, messages, boundary, paper, contentWidth, pageHeight }) {
    const dayText = eventDay(plan, date, formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), messages);
    const bar = {
        table: { widths: ['*'], body: [[{ text: dayText, bold: true, fontSize: SIZE.large, color: PAPER }]] },
        layout: { ...tableLayout, fillColor: () => GRAY.line },
    };
    if (!rows.length) {
        return { stack: [bar, { text: t(messages, 'export_pdf.heatmap_no_shifts'), color: GRAY.line, margin: [0, 4, 0, 0] }], margin: [0, 0, 0, 10], unbreakable: true };
    }
    rows.sort((a, b) => a.typeIdx - b.typeIdx);
    const all = rows.flatMap((r) => r.items);
    const span = gridSpan(all, boundary, MIN_SPAN);
    const step = gridStep(all, boundary);
    const slots = gridSlots(span, step);
    const gridWidth = contentWidth - paper.label;
    const cellW = Math.floor(Math.min(MAX_CELL, gridWidth / slots.length) * 10) / 10;
    const perHour = 60 / step;
    const hourW = cellW * perHour;

    const axis = [{ text: '', width: paper.label }];
    for (let i = 0; i < slots.length; i += perHour) {
        const label = formatTime(clockDate(date, slots[i].from, boundary), lang);
        axis.push({ text: hourW >= 28 ? label : label.slice(0, 2), width: hourW * Math.min(1, (slots.length - i) / perHour), fontSize: SIZE.small, noWrap: true, margin: [1, 0, 0, 0] });
    }

    const labelChars = Math.floor(paper.label / (SIZE.body * 0.62));
    const body = rows.map(({ type, items }) => ({
        columns: [
            { text: cut(pick(type, 'title', lang, multi) || '–', labelChars), bold: true, width: paper.label, margin: [0, (ROW_H - SIZE.body * 1.17) / 2, 4, 0] },
            ...slots.map((slot) => cell(classify(slotItems(items, slot)), cellW, { midnight: isMidnight(slot.from, boundary) && slot.from > span.startMin })),
        ],
        columnGap: 0,
    }));

    const height = 24 + 12 + rows.length * ROW_H;
    return {
        stack: [bar, { columns: axis, columnGap: 0, margin: [0, 3, 0, 1] }, ...body],
        margin: [0, 0, 0, 10],
        ...(height < pageHeight ? { unbreakable: true } : {}),
    };
}
