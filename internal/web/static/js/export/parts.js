// Building blocks shared by the PDF layouts: footer, table style, header cell, export time stamp.

import { formatDate, formatTime, instantInZone } from '../datetime.js';
import { t } from './common.js';
import { SIZE, GRAY, LINE, PAGE_MARGIN } from './tokens.js';

/** "dd.mm.yyyy hh:mm" of the export instant in the plan's time zone. */
export function exportStamp(data, lang) {
    const stamp = instantInZone(data.exported_at, data.plan.time_zone);
    return stamp
        ? formatDate(stamp, lang, { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + formatTime(stamp, lang)
        : '';
}

/** Page footer: export time left, optional legend in the middle, page counter right. */
export function footer(messages, stampText, { legendKey, pageKey = 'export_pdf.sheet', margin = PAGE_MARGIN } = {}) {
    const small = { fontSize: SIZE.small };
    return (current, total) => ({
        columns: [
            { text: t(messages, 'export_pdf.updated') + ' ' + stampText, ...small },
            { text: legendKey ? t(messages, legendKey) : '', alignment: 'center', ...small },
            { text: t(messages, pageKey) + ' ' + current + '/' + total, alignment: 'right', ...small },
        ],
        margin: [margin[0], 8, margin[2], 0],
    });
}

/** pdfmake column widths exclude padding and line: every column is this much wider than its `widths` entry. */
export const COL_OVERHEAD = 2 + 2 + LINE;

/** Table layout: one line width and one line colour, tight padding. */
export const tableLayout = {
    hLineWidth: () => LINE,
    vLineWidth: () => LINE,
    hLineColor: () => GRAY.line,
    vLineColor: () => GRAY.line,
    paddingLeft: () => 2,
    paddingRight: () => 2,
    paddingTop: () => 1,
    paddingBottom: () => 1,
};

/** Cell of a table head row. */
export function headCell(text) {
    return { text, bold: true, fontSize: SIZE.small };
}

/** Cell of an unavailable place. */
export function blockedCell() {
    return { text: '', fillColor: GRAY.fill };
}
