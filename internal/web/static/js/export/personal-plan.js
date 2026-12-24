// Personal plan (E2): A5 portrait, one page (or more) per person with their own shifts only.
// Meant to be taken home or on the phone: what, when, where.
//
// Decisions:
// - One person starts on a new page. Header: small logo and the nickname (20 pt, shrinks to 13 pt, then wraps),
//   plan title and plan period (13 pt, from plan.start_date/end_date) below, QR code to the plan at the right
//   (opts.withQr, on by default in the modal). The QR code is small (one point per module, 25-29 pt) and sits exactly
//   on the content edge at the top and right (see QR_SIZE); its caption "Open plan" is right-aligned below it.
//   Summary line: number of shifts and total hours of the assignments (wishes are not counted).
// - Per day one table: dark grey bar with the day and the nickname (repeats when the table breaks onto
//   the next page), then a time strip, then the compact list. Day as in the data (logical day), so a
//   night shift stays with the evening.
// - Time strip: horizontal hour axis from the first full hour before the earliest start to the full hour after the
//   latest end of that day (at least 4 hours; hours after midnight continue as 24 = 00 and so on).
//   One bar per shift, overlapping labels get their own lanes. The label "12:00–14:00 Kitchen" stands
//   next to the bar (right, or left at the edge), never on it, because hatching would make it unreadable.
//   The axis differs per day, so bars are not comparable between days.
// - Shift type is shown by hatching (none, /, \, horizontal, vertical, cross; the sixth type onwards the patterns repeat;
//   the label carries the type name anyway), black lines on the fill for contrast, and reinforced by a light colour of
//   the type (TYPE_COLORS in tokens.js, by type position). Status: assignment = type colour fill and solid outline,
//   open wish (not decided yet) = white and dashed outline (hatching stays). Colour never carries meaning alone: on a
//   black and white print the fill is a light grey. The day bar is dark grey with white text (like the open shifts call),
//   the only white-on-grey element. No colour legend: every label and list row names the type.
// - Name in the header: font size shrinks so the name fits one line (about 0.56 em per character); below 13 pt it wraps
//   and is cut at twice the number of characters that fit one line at 13 pt.
// - List below the strip: status box (same look as the bar, with the type hatching), time, type with place,
//   comment (8 pt, at most 3 lines). Sorted by start.
// - Program: what runs during the shift (items linked to its type and overlapping it, `itemsForShift`), one line
//   "20:00–21:30 Title (1 h 30′)" each in black 8 pt at the top of the last column, above the grey comment (no
//   description, no link). One line each, only the title is cut; at most 3 lines, then "+N". No heading: the time says what it
//   is. It uses the free width beside the shift, so the plan stays compact; a plan without a program looks as before.
// - Printed: assignments and open wishes. Not printed: declined participations (never), other
//   people (no "with whom" column), experience requirements, load. `opts.people` decides what is an assignment and
//   what is a wish (derived in `personal-people.js` from buildModel(), not reimplemented here).
// - Nothing planned: the page says so and still carries name, plan and QR code.
// - Selection: opts.person = nickname or null for all persons (one page each, alphabetical).
// - Legend (box for wish) only if the person has open wishes.
// - Access: admins via the export modal (all persons or one), participants without login via "My shifts as PDF" (toolbar button and dialog with name choice) in the plan view
//   (nickname only, data from GET /api/plans/{token}/personal with just that person's shifts and entry; no extra privacy protection, Nr. 41).
// - Footer: plan title and "Personal plan", export time, page counter of the whole PDF.

import { formatDate, formatTime, parseDateTime, parseDate, addMinutes } from '../datetime.js';
import { itemsForShift, formatDuration } from '../program.js';
import { pick, pickPlain, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY, LINE, INK, PAPER, TYPE_COLORS } from './tokens.js';
import { eventDay, exportStamp, footer, tableLayout, COL_OVERHEAD } from './parts.js';

const PAGE_WIDTH = 419.53;
const CONTENT = PAGE_WIDTH - PAGE_MARGIN[0] - PAGE_MARGIN[2];
const BOX = 10;
const BOX_WIDTH = 10;
const TIME_WIDTH = 66;
const TYPE_WIDTH = 100;
// pdfmake draws the QR code with whole points per module (floor(fit / modules)) and no quiet zone of its own. A fit of 44
// gives one point per module for every URL up to 44 modules (25 modules = 25 pt = 9 mm for a short address, about 29 pt
// for a typical one; the previous 52 gave two points = 50 pt). The code is right-aligned in its column, so its top and right
// edges meet the content edge whatever the address length (measured at 288 dpi: top at 20 pt, right edge at 395.5 pt).
// The white page margin and the gap to the title serve as quiet zone.
const QR_SIZE = 44;
const LOGO_WIDTH = 18;
const CHAR_WIDTH = 0.56;  // average Roboto character width in em (a little wide on purpose)
const LANE = 14;
const BAR_HEIGHT = 11;
const AXIS_HEIGHT = 12;
const MIN_SPAN = 240;     // minutes: shortest axis
const PATTERNS = 6;
const DASH = { length: 3, space: 2 };
const MAX_COMMENT_LINES = 3;
const MAX_PROGRAM_LINES = 3;

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @param {{lang: string, withQr: boolean, person: (string|null), people: Array<{name: string, entries: Array<{shiftId: number, wish: boolean}>}>}} opts
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildPersonalPlan(data, opts, messages, logoSvg) {
    const { lang, withQr } = opts;
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);

    // All shifts by id with their type, the type's position and the day of the data.
    const index = new Map();
    (data.shift_types || []).forEach((type, typeIdx) => {
        for (const day of type.shift_days || []) {
            for (const shift of day.shifts || []) index.set(shift.id, { shift, type, typeIdx, date: day.date });
        }
    });

    const people = (opts.people || []).filter((p) => !opts.person || p.name === opts.person);
    const content = [];
    people.forEach((person, i) => {
        const rows = person.entries
            .filter((e) => index.has(e.shiftId))
            .map((e) => ({ ...index.get(e.shiftId), wish: e.wish }));
        content.push(...personPages({ person, rows, first: i === 0, plan, program: data.program || [], planTitle, withQr, logoSvg, messages, lang, multi }));
    });

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.personal_doc') },
        pageSize: 'A5',
        pageOrientation: 'portrait',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docType: t(messages, 'export_pdf.personal_doc'), eventTitle: planTitle, page: ['A5', 'portrait'],
            pageKey: 'export_pdf.page',
        }),
        content,
    };
}

function personPages({ person, rows, first, plan, program, planTitle, withQr, logoSvg, messages, lang, multi }) {
    const out = [];
    const hasWish = rows.some((r) => r.wish);
    const einsatz = rows.filter((r) => !r.wish);
    const minutes = einsatz.reduce((sum, r) => sum + r.shift.duration, 0);

    const head = header({ name: person.name, plan, planTitle, withQr, logoSvg, messages, lang });
    if (!first) head.pageBreak = 'before';
    out.push(head);

    if (rows.length === 0) {
        out.push({ text: t(messages, 'export_pdf.personal_empty'), fontSize: SIZE.large, margin: [0, 10, 0, 0] });
        return out;
    }

    if (einsatz.length > 0) out.push({
        text: t(messages, 'export_pdf.personal_shifts') + ': ' + einsatz.length + '     '
            + t(messages, 'export_pdf.personal_total') + ': ' + hoursText(minutes, lang) + ' ' + t(messages, 'export_pdf.personal_hours_unit'),
        bold: true,
        fontSize: SIZE.large,
        margin: [0, 0, 0, hasWish ? 3 : 8],
    });
    if (hasWish) {
        out.push({
            columns: [
                { canvas: statusBox(true, 0), width: BOX + 4, margin: [0, 1, 0, 0] },
                { text: t(messages, 'export_pdf.personal_wish_legend'), fontSize: SIZE.small, width: '*' },
            ],
            margin: [0, 0, 0, 8],
        });
    }

    // Days in order, rows by start time, same start by type order.
    const days = new Map();
    for (const r of rows) {
        if (!days.has(r.date)) days.set(r.date, []);
        days.get(r.date).push(r);
    }
    for (const date of [...days.keys()].sort()) {
        const dayRows = days.get(date).sort((a, b) =>
            a.shift.start_time.localeCompare(b.shift.start_time) || a.typeIdx - b.typeIdx);
        out.push(dayTable(date, dayRows, { name: person.name, lang, multi, messages, plan, program }));
    }
    return out;
}

function hoursText(minutes, lang) {
    const h = Math.round(minutes / 6) / 10; // one decimal
    return String(h).replace('.', lang === 'de' ? ',' : '.');
}

function header({ name, plan, planTitle, withQr, logoSvg, messages, lang }) {
    const qrWidth = withQr && plan.token ? QR_SIZE + 10 : 0;
    const nameWidth = CONTENT - qrWidth - (logoSvg ? LOGO_WIDTH + 10 : 0);
    const size = Math.max(SIZE.large, Math.min(SIZE.title, nameWidth / (CHAR_WIDTH * name.length)));
    // Two lines of 13 pt are the most that fit; longer names end with an ellipsis.
    const shown = cut(name, Math.floor(nameWidth / (CHAR_WIDTH * SIZE.large)) * 2);
    const period = planPeriod(plan, lang);
    const columns = [
        {
            width: '*',
            stack: [
                {
                    columns: [
                        ...(logoSvg ? [{ svg: logoSvg, width: LOGO_WIDTH, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
                        { text: shown, bold: true, fontSize: size, width: '*' },
                    ],
                },
                { text: planTitle, fontSize: SIZE.large, margin: [0, 4, 0, 0] },
                ...(period ? [{ text: period, fontSize: SIZE.large, margin: [0, 1, 0, 0] }] : []),
            ],
        },
    ];
    if (qrWidth) {
        columns.push({ text: '', width: 10 }, { width: QR_SIZE, stack: [
            { qr: window.location.origin + '/plans/' + plan.token, fit: QR_SIZE, alignment: 'right' },
            { text: t(messages, 'export_pdf.personal_qr'), fontSize: SIZE.small, alignment: 'right', noWrap: true, margin: [0, 2, 0, 0] },
        ] });
    }
    return { columns, margin: [0, 0, 0, 10] };
}

/** "12 July – 14 July 2025" from the plan's first and last day. */
function planPeriod(plan, lang) {
    const from = plan.start_date;
    const to = plan.end_date;
    if (!from) return '';
    if (!to || to === from) return formatDate(from, lang, { day: 'numeric', month: 'long', year: 'numeric' });
    return formatDate(from, lang, { day: 'numeric', month: 'long' }) + ' – ' + formatDate(to, lang, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Hatching lines inside a rectangle (x, y, w, h), clipped to it. Pattern 0 is plain. */
function hatch(pattern, x, y, w, h) {
    const lines = [];
    const line = (x1, y1, x2, y2) => lines.push({ type: 'line', x1, y1, x2, y2, lineWidth: LINE, lineColor: INK });
    const step = 4;
    const diagonal = (up) => {
        for (let k = -h; k < w; k += step) {
            const t1 = Math.max(0, -k);
            const t2 = Math.min(h, w - k);
            if (t2 <= t1) continue;
            if (up) line(x + k + t1, y + h - t1, x + k + t2, y + h - t2);
            else line(x + k + t1, y + t1, x + k + t2, y + t2);
        }
    };
    switch (pattern % PATTERNS) {
        case 1: diagonal(true); break;
        case 2: diagonal(false); break;
        case 3: for (let v = step / 2; v < h; v += step - 0.5) line(x, y + v, x + w, y + v); break;
        case 4: for (let v = step / 2; v < w; v += step - 0.5) line(x + v, y, x + v, y + h); break;
        case 5: diagonal(true); diagonal(false); break;
        default: break;
    }
    return lines;
}

/** Bar or box: assignment grey and solid, wish white and dashed; the type is the hatching. */
function shape(wish, pattern, x, y, w, h) {
    return [
        { type: 'rect', x, y, w, h, color: wish ? PAPER : TYPE_COLORS[pattern % TYPE_COLORS.length] },
        ...hatch(pattern, x, y, w, h),
        { type: 'rect', x, y, w, h, lineWidth: LINE * 2, lineColor: INK, ...(wish ? { dash: DASH } : {}) },
    ];
}

function statusBox(wish, pattern) {
    return shape(wish, pattern, 0.5, 0.5, BOX - 1, BOX - 1);
}

/** Time strip of one day as a canvas with the labels placed relative to it. */
function strip(rows, dayStart, width, { lang, multi }) {
    const items = rows.map((r) => {
        const start = parseDateTime(r.shift.start_time);
        const from = (start - dayStart) / 60000;
        return { r, from, to: from + r.shift.duration, label: label(r, start, lang, multi) };
    });
    const min = Math.floor(Math.min(...items.map((i) => i.from)) / 60) * 60;
    let max = Math.ceil(Math.max(...items.map((i) => i.to)) / 60) * 60;
    if (max - min < MIN_SPAN) max = min + MIN_SPAN;
    const px = width / (max - min);
    const xOf = (m) => (m - min) * px;

    // Lanes: a bar together with its label occupies an interval. A label that fits neither right nor left of the
    // bar (a long bar) goes into the lane below the bar.
    const lanes = [];
    const free = (lane, [a, b]) => !lanes[lane] || lanes[lane].every((o) => b <= o[0] || a >= o[1]);
    const take = (lane, interval) => { while (lanes.length <= lane) lanes.push([]); lanes[lane].push(interval); };
    for (const item of items) {
        const x1 = xOf(item.from);
        const x2 = xOf(item.to);
        const labelWidth = item.label.length * CHAR_WIDTH * SIZE.small;
        item.x1 = x1;
        item.x2 = x2;
        item.labelWidth = labelWidth;
        let labelX = x2 + 3;
        if (labelX + labelWidth > width) labelX = x1 - 3 - labelWidth;
        item.below = labelX < 0;
        let lane = 0;
        if (item.below) {
            item.labelX = Math.min(x1, width - labelWidth);
            const span = [Math.min(x1, item.labelX), Math.max(x2, item.labelX + labelWidth) + 4];
            while (!(free(lane, span) && free(lane + 1, span))) lane++;
            take(lane, span);
            take(lane + 1, span);
            item.labelLane = lane + 1;
        } else {
            item.labelX = labelX;
            const span = [Math.min(x1, labelX), Math.max(x2, labelX + labelWidth) + 4];
            while (!free(lane, span)) lane++;
            take(lane, span);
            item.labelLane = lane;
        }
        item.lane = lane;
    }

    const top = AXIS_HEIGHT + 2;
    const height = top + lanes.length * LANE;
    const canvas = [];
    // hour grid and axis
    const hourStep = px * 60 >= 14 ? 60 : 120;
    const labels = [];
    for (let m = Math.ceil(min / hourStep) * hourStep; m <= max; m += hourStep) {
        const x = xOf(m);
        canvas.push({ type: 'line', x1: x, y1: AXIS_HEIGHT - 2, x2: x, y2: height, lineWidth: LINE, lineColor: GRAY.fill });
        const text = String((m / 60) % 24);
        labels.push({ text, x: Math.min(width - text.length * 5, Math.max(0, x - text.length * 2.2)), y: 0 });
    }
    canvas.push({ type: 'line', x1: 0, y1: AXIS_HEIGHT - 2, x2: width, y2: AXIS_HEIGHT - 2, lineWidth: LINE, lineColor: GRAY.line });
    for (const item of items) {
        const y = top + item.lane * LANE + (LANE - BAR_HEIGHT) / 2;
        const w = Math.max(3, item.x2 - item.x1);
        canvas.push(...shape(item.r.wish, item.r.typeIdx, item.x1, y, w, BAR_HEIGHT));
        labels.push({ text: item.label, x: item.labelX, y: top + item.labelLane * LANE + 2.2, bold: !item.r.wish });
    }
    // fixes the canvas height (labels are positioned relative to its end)
    canvas.push({ type: 'line', x1: 0, y1: height, x2: 0.1, y2: height, lineWidth: 0, lineColor: PAPER });

    return {
        stack: [
            { canvas },
            ...labels.map((l) => ({
                text: l.text, fontSize: SIZE.small, bold: !!l.bold, noWrap: true,
                relativePosition: { x: l.x, y: l.y - height },
            })),
        ],
        unbreakable: true,
    };
}

function label(r, start, lang, multi) {
    const end = addMinutes(start, r.shift.duration);
    return formatTime(start, lang) + '–' + formatTime(end, lang) + ' ' + cut(pick(r.type, 'title', lang, multi), 22);
}

/**
 * Lines "20:00–21:30 Title (1 h 30′)" of the items running during the shift, at most MAX_PROGRAM_LINES, then "+N".
 * Only the title is cut: times and duration stay complete.
 */
function programLines(r, program, perLine, lang, multi) {
    const items = itemsForShift({ typeId: r.type.id, startTime: r.shift.start_time, lengthMinutes: r.shift.duration }, program);
    const hidden = items.length - MAX_PROGRAM_LINES;
    return items.slice(0, MAX_PROGRAM_LINES).map((item, i) => {
        const start = parseDateTime(item.start_time);
        const time = formatTime(start, lang) + '–' + formatTime(addMinutes(start, item.duration), lang) + ' ';
        const tail = ' (' + formatDuration(item.duration) + ')' + (hidden > 0 && i === MAX_PROGRAM_LINES - 1 ? ' +' + hidden : '');
        const title = cut(pick(item, 'title', lang, multi), Math.max(4, perLine - time.length - tail.length));
        return { text: time + title + tail, fontSize: SIZE.small, noWrap: true };
    });
}

function dayTable(date, rows, { name, lang, multi, messages, plan, program }) {
    const dayText = eventDay(plan, date, formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long' }), messages);
    const commentWidth = CONTENT - (BOX_WIDTH + TIME_WIDTH + TYPE_WIDTH) - 4 * COL_OVERHEAD;
    const stripWidth = CONTENT - 2 * COL_OVERHEAD;
    const perLine = Math.floor(commentWidth / (CHAR_WIDTH * SIZE.small));

    const body = [
        [
            { text: dayText, bold: true, fontSize: SIZE.large, color: PAPER, colSpan: 3 }, {}, {},
            { text: cut(name, 30), fontSize: SIZE.body, color: PAPER, alignment: 'right' },
        ],
        [{ ...strip(rows, parseDate(date), stripWidth, { lang, multi }), colSpan: 4 }, {}, {}, {}],
    ];
    for (const r of rows) {
        const start = parseDateTime(r.shift.start_time);
        const end = addMinutes(start, r.shift.duration);
        const location = pick(r.type, 'location', lang, multi);
        const comment = cut(pickPlain(r.shift, 'comment', lang, multi), perLine * MAX_COMMENT_LINES);
        body.push([
            { canvas: statusBox(r.wish, r.typeIdx), margin: [0, 1, 0, 0] },
            { text: formatTime(start, lang) + '–' + formatTime(end, lang), bold: !r.wish },
            {
                stack: [
                    { text: pick(r.type, 'title', lang, multi), bold: true },
                    ...(location ? [{ text: location, fontSize: SIZE.small }] : []),
                ],
            },
            { stack: [
                ...programLines(r, program, perLine, lang, multi),
                { text: comment, fontSize: SIZE.small, color: GRAY.line },
            ] },
        ]);
    }

    return {
        table: {
            headerRows: 1,
            keepWithHeaderRows: 2, // bar, strip and the first list row stay together
            dontBreakRows: true,
            widths: [BOX_WIDTH, TIME_WIDTH, TYPE_WIDTH, commentWidth],
            body,
        },
        layout: { ...tableLayout, fillColor: (row) => (row === 0 ? GRAY.line : null) },
        margin: [0, 0, 0, 10],
    };
}
