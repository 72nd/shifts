// Building blocks shared by the PDF layouts: footer, table style, header cell, export time stamp.

import { formatDate, formatTime, instantInZone, parseDate, dateKey, addDays, daysBetween } from '../datetime.js';
import { t } from './common.js';
import { SIZE, GRAY, LINE, BORDER, INK, ALERT, CELL_PAD, PAGE_MARGIN } from './tokens.js';

/** "dd.mm.yyyy hh:mm" of the export instant in the plan's time zone. */
export function exportStamp(data, lang) {
    const stamp = instantInZone(data.exported_at, data.plan.time_zone);
    return stamp
        ? formatDate(stamp, lang, { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + formatTime(stamp, lang)
        : '';
}

/**
 * Prefixes a day heading with the event day ("Day 3 · Saturday, ...") when the plan setting show_event_day is on
 * (same rule as the plan views: day 1 is plan.start_date, earlier days get no prefix). `date` is "YYYY-MM-DD".
 */
export function eventDay(plan, date, text, messages) {
    if (!plan?.show_event_day || !plan.start_date) return text;
    const day = parseDate(String(date).slice(0, 10));
    const start = parseDate(plan.start_date);
    if (!day || !start) return text;
    const n = daysBetween(start, day) + 1;
    return n >= 1 ? `${t(messages, 'shift_plans.view.event_day').replace('{n}', n)} \u00B7 ${text}` : text;
}

/** Page widths in pt (portrait) of the paper sizes the layouts use. */
const PAPER_WIDTH = { A5: 419.53, A4: 595.28, A3: 841.89 };
const PAPER_HEIGHT = { A5: 595.28, A4: 841.89, A3: 1190.55 };

/** Width in pt of a page. */
function pageWidthOf(size, orientation) {
    return (orientation === 'landscape' ? PAPER_HEIGHT : PAPER_WIDTH)[size];
}

/** Shortens `text` to at most `max` characters, ending in an ellipsis. */
function shorten(text, max) {
    if (text.length <= max) return text;
    return text.slice(0, Math.max(1, max - 1)).trimEnd() + '\u2026';
}

const FOOTER_CENTRE_WIDTH = 110; // fits "Seite 99/99" and a poster page label

/**
 * Page footer on every page, three zones on ONE line each: left "<docType> – <eventTitle>" (bold type, the event title
 * is shortened with an ellipsis by a character budget from the page width), centre an optional page label (bold) and
 * the page counter, right the export time ("Stand: ..."). The outer zones have equal width, so the centre is centred.
 * `page` is `[pageSize, pageOrientation]` as given to pdfmake, `pageKey` the label of the page counter.
 */
export function footer(messages, stampText, { docType, eventTitle, page, pageLabel, pageKey = 'export_pdf.page', margin = PAGE_MARGIN } = {}) {
    const small = { fontSize: SIZE.small };
    const zone = (pageWidthOf(...page) - margin[0] - margin[2] - FOOTER_CENTRE_WIDTH) / 2;
    const budget = Math.floor(zone / (SIZE.small * 0.55)); // average glyph width of Roboto bold, with some reserve
    const left = shorten(eventTitle || '', budget - docType.length - 3);
    return (current, total) => ({
        columns: [
            { text: [{ text: docType, bold: true }, left ? ' \u2013 ' + left : ''], width: '*', noWrap: true, ...small },
            {
                text: [
                    pageLabel && pageLabel(current) ? { text: pageLabel(current) + '  ', bold: true } : '',
                    t(messages, pageKey) + ' ' + current + '/' + total,
                ],
                width: FOOTER_CENTRE_WIDTH,
                alignment: 'center',
                noWrap: true,
                ...small,
            },
            { text: t(messages, 'export_pdf.updated') + ' ' + stampText, width: '*', alignment: 'right', noWrap: true, ...small },
        ],
        margin: [margin[0], 8, margin[2], 0],
    });
}

/** Nicknames of the active participants of a shift (declined participations are never printed). */
export function participantNames(shift) {
    return (shift.participants || []).filter((p) => p.status !== 'declined').map((p) => p.name);
}

/** pdfmake column widths exclude padding and line: every column is this much wider than its `widths` entry. */
export const COL_OVERHEAD = 2 * CELL_PAD + LINE;

/** Table layout: one line width and one line colour, equal padding on all sides. */
export const tableLayout = {
    hLineWidth: () => LINE,
    vLineWidth: () => LINE,
    hLineColor: () => GRAY.line,
    vLineColor: () => GRAY.line,
    paddingLeft: () => CELL_PAD,
    paddingRight: () => CELL_PAD,
    paddingTop: () => CELL_PAD,
    paddingBottom: () => CELL_PAD,
};

/** Cell of a table head row. */
export function headCell(text) {
    return { text, bold: true, fontSize: SIZE.body };
}

/**
 * Bar of the filled share of a shift, drawn as vector shapes. Colour only reinforces (the numbers stay next to it):
 * amber from half filled, orange below, red for nobody (empty bar, thicker outline), black when full.
 */
export function staffBar(filled, required, width) {
    const share = Math.min(1, filled / required);
    const color = share >= 1 ? INK : share === 0 ? ALERT.high : share < 0.5 ? ALERT.mid : ALERT.low;
    return {
        canvas: [
            { type: 'rect', x: 0, y: 0, w: width, h: 7, lineWidth: share === 0 ? BORDER.thin : LINE, lineColor: color },
            ...(share > 0 ? [{ type: 'rect', x: 0, y: 0, w: width * share, h: 7, color }] : []),
        ],
    };
}

/** Day keys from the plan's first to last day plus all `shiftDays` (day keys with shifts), sorted. */
export function planDays(plan, shiftDays) {
    const keys = new Set(shiftDays);
    const from = (plan.start_date || '').slice(0, 10);
    const to = (plan.end_date || '').slice(0, 10);
    if (from && to) {
        const start = parseDate(from);
        const count = daysBetween(start, parseDate(to));
        if (count >= 0 && count < 400) for (let i = 0; i <= count; i++) keys.add(dateKey(addDays(start, i)));
    }
    return [...keys].sort();
}

/** "12. July – 13. July 2025" of sorted day keys. */
export function periodText(dates, lang) {
    const full = { day: 'numeric', month: 'long', year: 'numeric' };
    if (dates.length === 1) return formatDate(dates[0], lang, full);
    const sameYear = dates[0].slice(0, 4) === dates[dates.length - 1].slice(0, 4);
    return formatDate(dates[0], lang, sameYear ? { day: 'numeric', month: 'long' } : full) + ' \u2013 ' + formatDate(dates[dates.length - 1], lang, full);
}

/** Two ellipses side by side (unlimited), centred at (cx, cy); canvas items. */
export function infinity(cx, cy, color) {
    return [-3, 3].map((dx) => ({ type: 'ellipse', x: cx + dx, y: cy, color: null, lineWidth: BORDER.thin, lineColor: color, r1: 3.2, r2: 2.2 }));
}

/** Small padlock (5 x 6 pt) with its top left corner at (x, y); canvas items. */
export function padlock(x, y, color) {
    return [
        { type: 'polyline', lineWidth: BORDER.thin, lineColor: color, points: [{ x: x + 1, y: y + 2 }, { x: x + 1, y }, { x: x + 4, y }, { x: x + 4, y: y + 2 }] },
        { type: 'rect', x, y: y + 2, w: 5, h: 4, color },
    ];
}
