// Timeline overview (E9, replaces the old timetable): A4 or A3 landscape, one block per day, a horizontal time axis,
// one row per shift type, one bar per shift. Working sheet for organisers (admin only: it reads the export data).
//
// Geometry (day offsets, grid span, minute -> x) comes from `timegrid.js`, shared with the heatmap (E7). Lanes
// (overlapping shifts of one type stacked below each other) come from `assignOverlapLanes` of the browser module
// `timetable-view-layout.js`, the same function as the timetable in the web app.
//
// Needs NO coordination (unlike E6/E7): it only shows shifts, times and sign-ups, no coordination data. It replaces the
// old timetable, which every plan could print, so the modal offers it for every plan (no `needsCoordination`).
//
// Decisions:
// - Header (first page): logo, title (20 pt), plan name and period (13 pt), legend. Footer as in the other layouts.
// - One block per day (logical day as in the export data, day boundary honoured, shifts after midnight belong to the
//   day before). A block is a dark grey day bar (13 pt bold, white), the hour axis and one row per shift type; it is
//   never split across pages if it fits on one page, so short days share a page. Days of the plan without a shift get
//   the bar and one line "no shifts".
// - Rows: only the types that have shifts on that day, in the order of the types. Label column: type title (bold,
//   cut with "…") and, if the row is high enough, the place in 8 pt grey. Row height = lanes x lane height.
// - Axis (option `axis`, remembered in the modal): 'day' (default) = own range per day, 'common' = one range for ALL days
//   (earliest start to latest end of the whole plan) so days can be compared; the legend then names the range. Per day:
//   first start to last end, rounded to full wall-clock hours, at least 6 hours, scaled to the full
//   width (no cap: a short day uses the page). Hour lines in light grey, the midnight line black and thick. Hour labels
//   "08:00" (only "08" when narrow, every second hour when very narrow). A shift is cut at the end of the logical day.
// - Bars: x/width from start/end. Tint of the type (`TYPE_COLORS`, by the position of the type) fills the share of
//   filled places from the left, the rest is white; a thin line marks the edge of the fill.
//   Empty (nobody, limited shift): white, thick red frame (colour only reinforces: the frame is thick, the number
//   says 0/n). Partial: tint share + edge line. Full: all tint. Overbooked (more sign-ups than places): all tint, double
//   black frame, "+" after the number. Unlimited (no need): white, dashed frame, infinity sign and the number of sign-ups.
//   Locked: padlock top right (vector). Text is black on white or tint, always at least 8 pt.
// - Bar text (`barText`, widths estimated conservatively, nothing may leave the bar): "10:00–12:00  2/3" on one line;
//   when too narrow two lines (time, number); when still too narrow only the number; when even that does not fit the
//   number is printed to the right of the bar if the lane is free there, else omitted (the bar and its position on
//   the axis still say when). A locked shift reserves room for the padlock.
// - Unlimited means required < 0 only; required = 0 is a placeholder: grey bar with its time, no count.
//   Border widths come from `BORDER` in tokens.js.
// - Inner padding: text in an overbooked bar starts 5 pt from the edge (clear of the double frame), the padlock moves
//   with it. The fill edge line of a partial bar is left out where it would cross the text. Names are never cut
//   mid-word below 4 letters: such a name is left out and the last line ends in "…".
// - Names (option `names`, default off): below the header line the nicknames of the bar (all except declined),
//   comma separated, wrapped to the bar width, at most 3 lines, then "…". Names only in bars wider than 36 pt. The lane
//   height grows with the lines needed. Not printed: declined participations, experience, comments.
// - Lanes: shifts of one type that overlap in time are stacked (the first lane that is free). Lane height is the same
//   for the whole row (header lines plus name lines of the highest bar).
// - Program: above the bars of a type row, what happens there (items linked to the type, `data.program`): a black
//   line over the item's time with a tick at its start, below it "20:00 Title" in 8 pt. The text may run on to the
//   right up to the next item of its line; items that would leave each other less than `PROG_MIN` pt (or their text,
//   if shorter) go into another line. Start time and title only. An item over the day boundary is split like in the
//   web timeline. A type (and a day) with program but without a shift gets a row too, so the gap shows, and the hour
//   axis covers the program. Items without a type are not printed. No program: the plan looks as before.
// - Tokens only (sizes, grays, tints); the legend draws bars with the same code as the rows. Symbols are vector shapes.
// - No shift in the plan (program or not): the PDF stays empty (the modal shows a message).

import { formatDate, formatTime, parseDateTime } from '../datetime.js';
import { boundaryMinutes } from '../stats/compute.js';
import { assignOverlapLanes } from '../timetable-view-layout.js';
import { timelineProgram } from '../program.js';
import { pick, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY, LINE, BORDER, INK, PAPER, ALERT, TYPE_COLORS } from './tokens.js';
import { eventDay, exportStamp, footer, tableLayout, participantNames, planDays, periodText, infinity, padlock } from './parts.js';
import { shiftOffsets, gridSpan, clockDate, isMidnight, minuteToX } from './timegrid.js';

const PAPERS = {
    A4: { size: 'A4', width: 841.89, height: 595.28, label: 110 },
    A3: { size: 'A3', width: 1190.55, height: 841.89, label: 150 },
};
const MIN_SPAN = 360;
const PAD = 2;          // inside a bar
const PAD_OVER = 5;     // inside an overbooked bar: clear of the double frame
const MIN_CUT = 4;      // a name is shortened with "…" only if at least this many letters stay
const LH = 9.4;         // line height of 8 pt text
const LANE_GAP = 2;
const MIN_ROW = 16;
const NAME_LINES = 3;
const MIN_NAME_WIDTH = 36;
const LOCK_W = 7;
const INF_W = 13;       // infinity sign
const GAP = 5;          // between time and number
const HEAD_RESERVE = 90; // title block and legend on the first page
const DAY_HEAD = 40;    // day bar and axis
const DASH = { length: 2, space: 2 };
const PROG_LANE = LH + 4; // one line of program items: mark and text
const PROG_MIN = 90;      // room an item claims for its text before it moves to another line

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
const rect = (x, y, w, h, o) => ({ type: 'rect', x, y, w, h, ...o });

/** Estimated width of 8 pt Roboto text; deliberately generous (letters count as wide ones). */
function textW(text, bold = false) {
    let em = 0;
    for (const ch of text) {
        if (ch >= '0' && ch <= '9') em += 0.58;
        else if (ch === ':' || ch === ',' || ch === '.') em += 0.3;
        else if (ch === ' ') em += 0.27;
        else if (ch === '/') em += 0.42;
        else if (ch === '–' || ch === '+') em += 0.58;
        else em += 0.62;
    }
    return em * SIZE.small * (bold ? 1.05 : 1);
}

/** Text shortened with "…" so that it fits `avail` pt. */
function fitText(text, avail) {
    if (textW(text) <= avail) return text;
    let r = text;
    while (r.length > 1 && textW(r + '…') > avail) r = r.slice(0, -1);
    return r.trimEnd() + '…';
}

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @param {{lang: string, paper?: 'A4'|'A3', names?: boolean, axis?: 'day'|'common'}} opts
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildTimeline(data, opts, messages, logoSvg) {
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
            const items = (day.shifts || []).map((shift) => {
                const { from, to } = shiftOffsets(shift, day.date, boundary);
                return {
                    shift, from, to, startMinutes: from, endMinutes: to, durationMinutes: to - from,
                    filled: participantNames(shift).length, names: participantNames(shift),
                };
            }).filter((i) => i.to > i.from);
            if (!items.length) continue;
            if (!byDay.has(day.date)) byDay.set(day.date, []);
            byDay.get(day.date).push({ type, typeIdx, items });
        }
    });

    // day -> type id -> program items of that type on that day, as offsets like the shifts
    const program = programByDay(data.program || [], data.shift_types || [], boundary, lang, multi);

    const content = [];
    if (byDay.size > 0) {
        for (const [date, types] of program) {
            if (!byDay.has(date)) byDay.set(date, []);
            const rows = byDay.get(date);
            for (const [typeIdx, marks] of types) {
                let row = rows.find((r) => r.typeIdx === typeIdx);
                if (!row) rows.push(row = { type: data.shift_types[typeIdx], typeIdx, items: [] });
                row.program = marks;
            }
        }
        const dates = planDays(plan, [...byDay.keys()]);
        content.push(header({ planTitle, period: periodText(dates, lang), logoSvg, messages }));
        // axis 'common': one span for all days (earliest start to latest end of the whole plan), else each day has its own
        const commonSpan = opts.axis === 'common' ? gridSpan([...byDay.values()].flatMap((rows) => rows.flatMap(spanItems)), boundary, MIN_SPAN) : null;
        const axisNote = commonSpan
            ? t(messages, 'export_pdf.timeline_axis_common') + ' ' + formatTime(clockDate(dates[0], commonSpan.startMin, boundary), lang) + '\u2013' + formatTime(clockDate(dates[0], commonSpan.endMin, boundary), lang)
            : '';
        content.push(legend(messages, !!opts.names, program.size > 0, axisNote));
        for (const date of dates) {
            content.push(...dayBlock(date, byDay.get(date) || [], { plan: data.plan, lang, multi, messages, boundary, paper, contentWidth, pageHeight, names: !!opts.names, commonSpan }));
        }
    }

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.timeline_doc') },
        pageSize: paper.size,
        pageOrientation: 'landscape',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docType: t(messages, 'export_pdf.timeline_doc'), eventTitle: planTitle, page: [paper.size, 'landscape'],
        }),
        content,
    };
}

/** Program items per logical day and shift type index; items without a (known) type are left out. */
function programByDay(items, types, boundary, lang, multi) {
    const days = new Map();
    for (const item of items) {
        const start = formatTime(parseDateTime(item.start_time), lang);
        const text = start + ' ' + pick(item, 'title', lang, multi);
        // one item at a time: the web timeline merges overlapping items, here each keeps its own title
        for (const [typeId, parts] of timelineProgram([item], boundary)) {
            const typeIdx = types.findIndex((type) => type.id === typeId);
            if (typeIdx < 0) continue;
            for (const [date, [part]] of parts) {
                if (!days.has(date)) days.set(date, new Map());
                if (!days.get(date).has(typeIdx)) days.get(date).set(typeIdx, []);
                days.get(date).get(typeIdx).push({ from: part.start, to: part.end, text });
            }
        }
    }
    return days;
}

/** Everything the hour axis of a row has to cover. */
const spanItems = (row) => [...row.items, ...(row.program || [])];

/**
 * Places the program items of a row: each gets `x`, `w` (its time), `lane` and `room` (width for its text,
 * up to the next item of the lane). Returns the number of lanes.
 */
function layoutProgram(marks, span, gridW) {
    const lanes = [];
    for (const mark of [...marks].sort((a, b) => a.from - b.from || a.to - b.to)) {
        mark.x = minuteToX(mark.from, span, gridW);
        mark.w = Math.max(2, minuteToX(mark.to, span, gridW) - mark.x);
        const claim = Math.max(mark.w, Math.min(PROG_MIN, textW(mark.text) + 4));
        // an item near the right edge starts its text early enough to stay inside
        mark.textX = Math.max(0, Math.min(mark.x + 1, gridW - claim));
        let lane = lanes.findIndex((l) => l.end <= Math.min(mark.x, mark.textX));
        if (lane < 0) lane = lanes.push({ end: 0, last: null }) - 1;
        const previous = lanes[lane].last;
        if (previous) previous.room = Math.min(mark.x, mark.textX) - previous.textX - 2;
        mark.lane = lane;
        mark.room = gridW - mark.textX;
        lanes[lane] = { end: Math.max(mark.x + mark.w, mark.textX + claim), last: mark };
    }
    return lanes.length;
}

function header({ planTitle, period, logoSvg, messages }) {
    return {
        stack: [
            {
                columns: [
                    ...(logoSvg ? [{ svg: logoSvg, width: 18, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
                    { text: t(messages, 'export_pdf.timeline_doc'), bold: true, fontSize: SIZE.title, width: '*' },
                ],
            },
            { text: planTitle + '   ' + period, fontSize: SIZE.large, margin: [0, 4, 0, 0] },
        ],
        margin: [0, 0, 0, 6],
    };
}

// ---- bars ----

/** State of a shift: unlimited (required < 0), placeholder (required = 0), empty (nobody), partial, full or over (more sign-ups than places). */
function classify(item) {
    const required = item.shift.required;
    if (required < 0) return { kind: 'unlimited', count: item.filled };
    if (required === 0) return { kind: 'placeholder' };
    const kind = item.filled === 0 ? 'empty' : item.filled < required ? 'partial' : item.filled > required ? 'over' : 'full';
    return { kind, ratio: Math.min(1, item.filled / required), filled: item.filled, need: required };
}

/** Vertical edge line of the fill at `ex` (bar top `y`, height `h`), left out where it would run through text (`cuts` = y bands). */
function edgeLine(ex, y, h, cuts) {
    const lines = [];
    let from = y;
    for (const [c0, c1] of [...cuts].sort((a, b) => a[0] - b[0])) {
        if (c0 > from) lines.push({ type: 'line', x1: ex, y1: from, x2: ex, y2: c0, lineWidth: LINE, lineColor: INK });
        from = Math.max(from, c1);
    }
    if (from < y + h) lines.push({ type: 'line', x1: ex, y1: from, x2: ex, y2: y + h, lineWidth: LINE, lineColor: INK });
    return lines;
}

/** Canvas items of a bar at (x, y) of size w x h; `tint` is the type colour. */
function barShapes(c, x, y, w, h, tint, cuts = []) {
    const items = [rect(x, y, w, h, { color: PAPER })];
    switch (c.kind) {
        case 'unlimited':
            items.push(rect(x + 0.5, y + 0.5, w - 1, h - 1, { color: null, lineWidth: BORDER.thin, lineColor: INK, dash: DASH }));
            break;
        case 'empty':
            items.push(rect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, { color: null, lineWidth: BORDER.mid, lineColor: ALERT.high }));
            break;
        case 'partial':
            items.push(rect(x, y, w * c.ratio, h, { color: tint }),
                ...edgeLine(x + w * c.ratio, y, h, cuts),
                rect(x, y, w, h, { color: null, lineWidth: LINE, lineColor: INK }));
            break;
        case 'over':
            items.push(rect(x, y, w, h, { color: tint }),
                rect(x + BORDER.mid / 2, y + BORDER.mid / 2, w - BORDER.mid, h - BORDER.mid, { color: null, lineWidth: BORDER.mid, lineColor: INK }),
                ...(w > 8 && h > 8 ? [rect(x + 3, y + 3, w - 6, h - 6, { color: null, lineWidth: LINE, lineColor: INK })] : []));
            break;
        case 'placeholder':
            items.push(rect(x, y, w, h, { color: GRAY.fill, lineWidth: LINE, lineColor: GRAY.line }));
            break;
        default: // full
            items.push(rect(x, y, w, h, { color: tint }), rect(x, y, w, h, { color: null, lineWidth: LINE, lineColor: INK }));
    }
    return items;
}

/** Segments of the occupancy text: the number, for unlimited shifts the infinity sign and the number of sign-ups. */
function occupancy(c) {
    if (c.kind === 'placeholder') return []; // no places, no count: the grey bar says it
    if (c.kind === 'unlimited') return [{ sym: 'inf', w: INF_W }, { s: String(c.count), bold: true }];
    return [{ s: c.filled + '/' + c.need + (c.kind === 'over' ? '+' : ''), bold: true }];
}

const segW = (seg) => (seg.sym ? seg.w : textW(seg.s, seg.bold));
const segsW = (segs) => segs.reduce((sum, seg) => sum + segW(seg), 0);

/** `line` (names joined by ", ") ending in "…": whole names are dropped until it fits `avail` pt. */
function endWithEllipsis(line, avail) {
    let base = line.replace(/,$/, '');
    while (textW(base + '…') > avail && base.includes(', ')) base = base.slice(0, base.lastIndexOf(', '));
    return textW(base + '…') <= avail ? base + '…' : fitText(base, avail);
}

/**
 * Wraps the names (comma separated) into at most `max` lines of `avail` pt. A name too wide for a line is shortened
 * with "…" only if at least MIN_CUT letters stay, else it is left out. When names are left out or do not fit into
 * `max` lines, the last line ends in "…".
 */
function wrapNames(names, avail, max) {
    const lines = [];
    let cur = '';
    let hidden = false;
    for (const name of names) {
        const fitted = fitText(name, avail);
        if (fitted !== name && fitted.length - 1 < MIN_CUT) { hidden = true; continue; }
        const cand = cur ? cur + ', ' + fitted : fitted;
        if (textW(cand) <= avail || !cur) cur = cand;
        else { lines.push(cur + ','); cur = fitted; }
    }
    if (cur) lines.push(cur);
    if (lines.length > max) { lines.length = max; hidden = true; }
    if (hidden && lines.length) lines[lines.length - 1] = endWithEllipsis(lines[lines.length - 1], avail);
    return lines;
}

/**
 * Text lines of a bar of width `w`: array of lines, each an array of segments `{ s, bold }` or `{ sym: 'inf', w }`.
 * Empty array when nothing fits inside the bar.
 */
function barText(item, c, w, timeText, withNames, pad) {
    const avail = w - 2 * pad - (item.shift.is_locked ? LOCK_W : 0);
    const time = [{ s: timeText }];
    const occ = occupancy(c);
    const tw = segsW(time);
    const ow = segsW(occ);
    let lines;
    if (!occ.length) {
        if (avail < tw) return [];
        lines = [time];
    } else if (avail >= tw + GAP + ow) lines = [[...time, { sym: 'gap', w: GAP }, ...occ]];
    else if (avail >= Math.max(tw, ow)) lines = [time, occ];
    else if (avail >= ow) lines = [occ];
    else return [];
    if (withNames && avail >= MIN_NAME_WIDTH && item.names.length) {
        for (const line of wrapNames(item.names, avail, NAME_LINES)) lines.push([{ s: line }]);
    }
    return lines;
}

/** Shapes and text nodes of a line of segments with its top left corner at (x, y). */
function emitLine(segs, x, y, shapes, texts) {
    let cx = x;
    for (const seg of segs) {
        if (seg.sym === 'inf') shapes.push(...infinity(cx + INF_W / 2 - 0.5, y + LH / 2 - 0.5, INK));
        else if (!seg.sym) {
            texts.push({ text: seg.s, bold: !!seg.bold, fontSize: SIZE.small, noWrap: true, relativePosition: { x: cx, y } });
        }
        cx += segW(seg);
    }
}

// ---- legend ----

function legend(messages, withNames, withProgram, axisNote) {
    const w = 40;
    const h = 12;
    const tint = TYPE_COLORS[0];
    const samples = [
        [{ kind: 'empty' }, 'timeline_empty'],
        [{ kind: 'partial', ratio: 0.5 }, 'timeline_partial'],
        [{ kind: 'full' }, 'timeline_full'],
        [{ kind: 'over' }, 'timeline_over'],
        [{ kind: 'unlimited' }, 'unlimited'],
        [{ kind: 'placeholder' }, 'placeholder'],
    ];
    const columns = [];
    for (const [c, key] of samples) {
        columns.push({ canvas: [...barShapes(c, 0, 0, w, h, tint), ...(c.kind === 'unlimited' ? infinity(w / 2, h / 2, INK) : [])], width: w });
        columns.push({ text: t(messages, 'export_pdf.' + key), width: 'auto', fontSize: SIZE.small, margin: [0, 1, 8, 0], noWrap: true });
    }
    columns.push({ canvas: [rect(0, 0, w, h, { color: PAPER, lineWidth: LINE, lineColor: INK }), ...padlock(w / 2 - 2.5, 3, INK)], width: w });
    columns.push({ text: t(messages, 'export_pdf.locked'), width: 'auto', fontSize: SIZE.small, margin: [0, 1, 0, 0], noWrap: true });
    return {
        stack: [
            { columns, columnGap: 3 },
            { text: t(messages, 'export_pdf.timeline_cell') + (withNames ? ' ' + t(messages, 'export_pdf.timeline_names') : '') + (withProgram ? ' ' + t(messages, 'export_pdf.timeline_program') : '') + (axisNote ? ' ' + axisNote : ''), fontSize: SIZE.small, color: GRAY.line, margin: [0, 3, 0, 0] },
        ],
        margin: [0, 0, 0, 10],
    };
}

// ---- day block ----

function dayBlock(date, rows, { plan, lang, multi, messages, boundary, paper, contentWidth, pageHeight, names, commonSpan }) {
    const dayText = eventDay(plan, date, formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), messages);
    const dayBar = (text) => ({
        table: { widths: ['*'], body: [[{ text, bold: true, fontSize: SIZE.large, color: PAPER }]] },
        layout: { ...tableLayout, fillColor: () => GRAY.line },
    });
    if (!rows.length) {
        return [{ stack: [dayBar(dayText), { text: t(messages, 'export_pdf.timeline_no_shifts'), color: GRAY.line, margin: [0, 4, 0, 0] }], margin: [0, 0, 0, 10], unbreakable: true }];
    }
    rows.sort((a, b) => a.typeIdx - b.typeIdx);
    const span = commonSpan || gridSpan(rows.flatMap(spanItems), boundary, MIN_SPAN);
    const gridW = contentWidth - paper.label;
    const hours = [];
    for (let m = span.startMin; m < span.endMin; m += 60) hours.push(m);
    const hourW = gridW / ((span.endMin - span.startMin) / 60);
    const hourLine = (m, h) => (m > span.startMin
        ? [isMidnight(m, boundary)
            ? { type: 'line', x1: minuteToX(m, span, gridW), y1: 0, x2: minuteToX(m, span, gridW), y2: h, lineWidth: BORDER.thick, lineColor: INK }
            : { type: 'line', x1: minuteToX(m, span, gridW), y1: 0, x2: minuteToX(m, span, gridW), y2: h, lineWidth: LINE, lineColor: GRAY.fill }]
        : []);

    // axis: ticks and hour labels
    const AXIS_H = 12;
    const every = hourW >= 14 ? 1 : 2;
    const axisShapes = hours.flatMap((m) => hourLine(m, AXIS_H));
    const axisTexts = [];
    hours.forEach((m, i) => {
        if (i % every) return;
        const full = formatTime(clockDate(date, m, boundary), lang);
        const x = minuteToX(m, span, gridW) + 1;
        const label = hourW * every >= 26 ? full : full.slice(0, 2);
        if (x + textW(label) > gridW) return;
        axisTexts.push({ text: label, fontSize: SIZE.small, noWrap: true, relativePosition: { x, y: 1 } });
    });
    const axis = {
        columns: [{ text: '', width: paper.label }, { stack: [{ canvas: axisShapes.length ? axisShapes : [rect(0, 0, 0, 0, {})], height: AXIS_H }, ...axisTexts.map((n) => ({ ...n, relativePosition: { x: n.relativePosition.x, y: n.relativePosition.y - AXIS_H } }))], width: gridW }],
        columnGap: 0,
        margin: [0, 3, 0, 1],
    };

    const labelChars = Math.floor(paper.label / (SIZE.body * 0.62));
    const body = rows.map(({ type, typeIdx, items, program = [] }) => {
        const tint = TYPE_COLORS[typeIdx % TYPE_COLORS.length];
        const lanes = assignOverlapLanes(items);
        // bars and their text
        const bars = items.map((item) => {
            const c = classify(item);
            const x = minuteToX(item.from, span, gridW);
            const w = Math.max(2, minuteToX(item.to, span, gridW) - x);
            const timeText = formatTime(clockDate(date, item.from, boundary), lang) + '–' + formatTime(clockDate(date, item.to, boundary), lang);
            const pad = c.kind === 'over' ? PAD_OVER : PAD;
            return { item, c, x, w, pad, lines: barText(item, c, w, timeText, names, pad) };
        });
        const maxLines = Math.max(2, ...bars.map((b) => b.lines.length));
        const rowPad = bars.some((b) => b.c.kind === 'over') ? PAD_OVER : PAD;
        const laneH = maxLines * LH + 2 * rowPad;
        // program lines sit above the bars; a row may have program and no shift
        const progH = layoutProgram(program, span, gridW) * PROG_LANE;
        const barsH = items.length ? lanes * (laneH + LANE_GAP) + LANE_GAP : 0;
        const rowH = Math.max(MIN_ROW, progH + barsH);
        const shapes = hours.flatMap((m) => hourLine(m, rowH));
        shapes.push({ type: 'line', x1: 0, y1: rowH, x2: gridW, y2: rowH, lineWidth: LINE, lineColor: GRAY.line });
        const texts = [];
        for (const mark of program) {
            const y = mark.lane * PROG_LANE + 2;
            shapes.push(
                { type: 'line', x1: mark.x, y1: y, x2: mark.x + mark.w, y2: y, lineWidth: BORDER.mid, lineColor: INK },
                { type: 'line', x1: mark.x + 0.5, y1: y, x2: mark.x + 0.5, y2: y + 5, lineWidth: LINE, lineColor: INK });
            texts.push({ text: fitText(mark.text, mark.room - 2), fontSize: SIZE.small, noWrap: true, relativePosition: { x: mark.textX + 2, y: y + 1.5 } });
        }
        for (const b of bars) {
            const y = progH + LANE_GAP + b.item.laneIndex * (laneH + LANE_GAP);
            const top = y + rowPad;
            // lines of text that the edge of the fill would cross
            const edge = b.x + b.w * b.c.ratio;
            const cuts = b.c.kind === 'partial'
                ? b.lines.map((segs, k) => [top + k * LH, top + (k + 1) * LH, b.x + b.pad + segsW(segs)]).filter((l) => edge >= b.x + b.pad - 1 && edge <= l[2] + 1).map((l) => [l[0], l[1]])
                : [];
            shapes.push(...barShapes(b.c, b.x, y, b.w, laneH, tint, cuts));
            if (b.item.shift.is_locked && b.w >= LOCK_W + 2 * b.pad) shapes.push(...padlock(b.x + b.w - LOCK_W + 1 - (b.pad - PAD), top, INK));
            if (b.lines.length) {
                b.lines.forEach((segs, k) => emitLine(segs, b.x + b.pad, top + k * LH, shapes, texts));
            } else {
                // number to the right of the bar, if the lane is free there
                const segs = occupancy(b.c);
                const next = bars.filter((o) => o !== b && o.item.laneIndex === b.item.laneIndex && o.x >= b.x + b.w).reduce((m, o) => Math.min(m, o.x), gridW);
                if (segs.length && b.x + b.w + 2 + segsW(segs) <= next - 2) emitLine(segs, b.x + b.w + 2, top, shapes, texts);
            }
        }
        const place = pick(type, 'location', lang, multi);
        const rowStack = {
            columns: [
                {
                    stack: [
                        { text: cut(pick(type, 'title', lang, multi) || '–', labelChars), bold: true, noWrap: true },
                        ...(place && rowH >= 26 ? [{ text: cut(place, Math.floor(paper.label / (SIZE.small * 0.62))), fontSize: SIZE.small, color: GRAY.line, noWrap: true }] : []),
                    ],
                    width: paper.label, margin: [0, rowH >= 26 ? 3 : (rowH - SIZE.body * 1.17) / 2, 4, 0],
                },
                { stack: [{ canvas: shapes, height: rowH }, ...texts.map((n) => ({ ...n, relativePosition: { x: n.relativePosition.x, y: n.relativePosition.y - rowH } }))], width: gridW },
            ],
            columnGap: 0,
        };
        return { node: rowStack, h: rowH };
    });

    // Chunks of rows that fit on a page next to the page header (day bar and axis repeat on a continued day)
    const limit = pageHeight - HEAD_RESERVE - DAY_HEAD;
    const chunks = [[]];
    let used = 0;
    for (const row of body) {
        if (used + row.h > limit && chunks[chunks.length - 1].length) { chunks.push([]); used = 0; }
        chunks[chunks.length - 1].push(row.node);
        used += row.h;
    }
    return chunks.map((nodes, i) => ({
        // pdfmake consumes nodes while laying out: a continued day needs its own copy of the axis
        stack: [dayBar(chunks.length > 1 ? `${dayText} (${i + 1}/${chunks.length})` : dayText), i === 0 ? axis : JSON.parse(JSON.stringify(axis)), ...nodes],
        margin: [0, 0, 0, 10],
        unbreakable: true,
    }));
}
