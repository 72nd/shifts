// Building blocks shared by the PDF layouts: footer, table style, header cell, export time stamp.

import { formatDate, formatTime, instantInZone } from '../datetime.js';
import { t } from './common.js';
import { SIZE, GRAY, LINE, CELL_PAD, PAGE_MARGIN } from './tokens.js';

/** "dd.mm.yyyy hh:mm" of the export instant in the plan's time zone. */
export function exportStamp(data, lang) {
    const stamp = instantInZone(data.exported_at, data.plan.time_zone);
    return stamp
        ? formatDate(stamp, lang, { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + formatTime(stamp, lang)
        : '';
}

/**
 * Page footer on every page: left what the document is and for which event (`docTitle`, e.g. "Summer fest – Poster")
 * and the export time, right an optional page label (bold) and the page counter.
 */
export function footer(messages, stampText, { docTitle, pageLabel, pageKey = 'export_pdf.sheet', margin = PAGE_MARGIN } = {}) {
    const small = { fontSize: SIZE.small };
    return (current, total) => ({
        columns: [
            {
                text: [
                    docTitle ? { text: docTitle + '   ', bold: true } : '',
                    t(messages, 'export_pdf.updated') + ' ' + stampText,
                ],
                ...small,
            },
            {
                text: [
                    pageLabel && pageLabel(current) ? { text: pageLabel(current) + '   ', bold: true } : '',
                    t(messages, pageKey) + ' ' + current + '/' + total,
                ],
                alignment: 'right',
                ...small,
            },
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
