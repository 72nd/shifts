// Person list (E5): A4 landscape table with one row per person, the "second screen" of the coordination.
// Admin only (names, experience, load, warnings). The numbers come from the coordination model of the
// browser (coordinate/model.js buildModel); nothing is computed a second time here.
//
// Input: the JSON export plus the person master data. `data.plan.fields` (person fields) and `data.people`
// (GET /people) are added by the export modal; the builder stays pure.
//
// Decisions:
// - One row per person known to the model (stored person row or at least one participation).
// - Columns in this order: warning mark, name (bold, wraps), experience level, target hours, hours, load
//   (hours x factor), load relative to the target in %, attendance, one column per person field, warnings, open
//   wishes, declined wishes.
// - Columns without any information are left out: experience (no experience field), attendance (nobody has
//   a value), target and relative load (nobody has a target).
// - Numbers are right-aligned with at most one decimal in the language of the PDF. Zero wishes stay empty so
//   that the non-empty cells stand out. Hours and load are always printed.
// - Target hours: own target, otherwise the plan default. Load relative to the target = load / target.
// - Warnings as in the coordination (overlap, break, day limit, outside attendance, above/below target),
//   one line per kind, repeated ones counted ("x2"); break shows the shortest break, day limit the longest day.
//   Hard warnings (overlap, break, day limit, attendance) get a warning triangle (vector shape, red outline,
//   black exclamation mark) in the first column and in front of the line; it is explained in the legend.
//   "Above/below target" has no symbol: at the start nearly everybody is below target.
// - Value highlighting (hours, load, load/target): never a filled cell. A thin bar (2.5 pt) under the number, as wide
//   as the column at most. Hours and load/target are measured against the person's target: full bar = 100 % of the
//   target (hours / target hours, load / target hours). Up to 100 % the bar grows in four steps of the blue scale
//   `SCALE` (darker = more). Above 100 % the bar stays capped at full width, turns orange (`OVER`, two steps: up to
//   125 % and beyond) and gets a black outline plus an end tick that stands out above and below the bar, so
//   "over target" also reads in black and white (length, outline and tick; colour only reinforces). Diverging
//   blue/orange scale, colour-blind safe. Persons without a target (and the whole hours column if nobody has a
//   target) have a bar relative to the highest value of the list in the blue scale, never orange: nothing to be
//   over. The load column (no target of its own) keeps this relative scale for everybody. Text stays black.
//   The legend shows the four blue steps and the over-target bar.
// - Person fields: all fields of the plan except the experience field (own column). Choice: option text,
//   yes/no: "Yes" or empty, number, text (cut). Modal option "Person fields" (on by default) switches them all
//   off together. Fields that do not fit the width (at least `fieldMin` per field) are not printed, the legend
//   says how many. Field heads are cut (`headChars`); longer heads wrap inside the word.
// - Paper (modal option): A4 or A3, both landscape. The width budget (name, level, attendance, field and
//   warning columns, cut lengths) comes from `PAPERS`; font sizes stay at the tokens. A4 fits about two fields,
//   A3 about five.
// - Sorting (modal option): by name (alphabetical in the PDF language) or by load, highest first.
// - Table: head row repeated on every page (dark grey, white text, 10 pt bold, wraps), rows never split across
//   pages, zebra stripes with GRAY.zebra. Body text 10 pt (name, numbers), 8 pt for attendance, fields, warnings.
// - Header on the first page: logo, title, plan name; below a grey legend (sorting, load, warning triangle,
//   value bar). Footer on every page as in the other layouts.
// - No confidentiality notice in the print (see concept E5). QR code: none.
// - Nobody to list: the PDF stays empty (the modal shows a message).

import { formatDate, formatTime } from '../datetime.js';
import { buildModel } from '../coordinate/model.js';
import { pick, t } from './common.js';
import { SIZE, PAGE_MARGIN, GRAY, INK, ALERT, SCALE, OVER } from './tokens.js';
import { exportStamp, footer, tableLayout, COL_OVERHEAD } from './parts.js';

// Page and column budget per paper; fonts stay at the token sizes, only widths and cut lengths grow.
const PAPERS = {
    A4: { size: 'A4', width: 841.89, name: 92, level: 52, attendance: 66, warnMin: 84, fieldMin: 50, fieldMax: 80, nameChars: 26, textChars: 28, headChars: 14 },
    A3: { size: 'A3', width: 1190.55, name: 150, level: 80, attendance: 110, warnMin: 170, fieldMin: 70, fieldMax: 130, nameChars: 40, textChars: 60, headChars: 22 },
};
const MARK_WIDTH = 11;
const NUM_WIDTH = 30;
const REL_WIDTH = 50;
const WISH_WIDTH = 54;
const HARD_WARNINGS = new Set(['overlap', 'rest', 'day', 'absent']);
const BAR_HEIGHT = 2.5;

const cut = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

/**
 * @param {object} data ExportData of the JSON export with `plan.fields` and `people` added
 * @param {{lang: string, sort: string, withFields: boolean, paper: string}} opts sort: 'name' | 'load', paper: 'A4' | 'A3'
 * @param {object} messages message file of the chosen language
 * @param {string|null} logoSvg
 * @returns {object} pdfmake document definition
 */
export function buildPersonList(data, opts, messages, logoSvg) {
    const { lang } = opts;
    const sort = opts.sort === 'load' ? 'load' : 'name';
    const withFields = opts.withFields !== false;
    const paper = PAPERS[opts.paper] || PAPERS.A4;
    const plan = data.plan;
    const multi = !!plan.is_multilingual;
    const planTitle = pick(plan, 'title', lang, multi);
    const num = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: 1 });
    const fmt = (n) => num.format(Math.round(n * 10) / 10);
    const tr = (key, params = {}) => Object.entries(params)
        .reduce((text, [k, v]) => text.replace('{' + k + '}', v), t(messages, key));

    // The export groups shifts by day; the model wants the shifts per type.
    const types = (data.shift_types || []).map((type) => ({
        ...type,
        shifts: (type.shift_days || []).flatMap((day) => day.shifts || []),
    }));
    const model = buildModel(plan, types, data.people || []);
    const persons = [...model.persons.values()];
    persons.sort(sort === 'load'
        ? (a, b) => b.load - a.load || b.hours - a.hours || a.name.localeCompare(b.name, lang)
        : (a, b) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' }) || a.name.localeCompare(b.name, lang));

    const content = [];
    if (persons.length > 0) {
        const expField = model.experience.field;
        const fieldsAll = withFields
            ? (plan.fields || []).filter((f) => !expField || f.id !== expField.id)
            : [];
        const hasLevel = !!expField;
        const hasAttendance = persons.some((p) => p.attendance.from || p.attendance.until);
        const hasTarget = persons.some((p) => p.targetMin);

        // Fixed widths; fields and warnings share the rest.
        const fixed = [MARK_WIDTH, paper.name, NUM_WIDTH, NUM_WIDTH];
        if (hasTarget) fixed.push(NUM_WIDTH, REL_WIDTH);
        if (hasLevel) fixed.push(paper.level);
        if (hasAttendance) fixed.push(paper.attendance);
        fixed.push(WISH_WIDTH, WISH_WIDTH);
        const free = paper.width - PAGE_MARGIN[0] - PAGE_MARGIN[2]
            - fixed.reduce((sum, w) => sum + w + COL_OVERHEAD, 0) - COL_OVERHEAD; // minus the warnings column
        const fitting = Math.max(0, Math.floor((free - paper.warnMin) / (paper.fieldMin + COL_OVERHEAD)));
        const fields = fieldsAll.slice(0, fitting);
        const cutFields = fieldsAll.length - fields.length;
        const fieldWidth = fields.length
            ? Math.min(paper.fieldMax, Math.floor((free - paper.warnMin) / fields.length) - COL_OVERHEAD)
            : 0;
        const warnWidth = free - fields.length * (fieldWidth + COL_OVERHEAD);

        // Value bars: load relative to the highest load of the list; hours and load/target against the target
        // (persons without a target: hours relative to the highest hours).
        const maxLoad = Math.max(...persons.map((p) => p.load), 0.1);
        const maxHours = Math.max(...persons.map((p) => p.hours), 0.1);
        const loadBar = (p) => ({ ratio: Math.min(1, p.load / maxLoad), over: false });
        const hoursBar = (p) => (p.targetMin ? targetBar(p.hours / (p.targetMin / 60)) : { ratio: Math.min(1, p.hours / maxHours), over: false });
        const relBar = (p) => targetBar(p.load / (p.targetMin / 60));

        // Columns: head text, width, alignment, cell function.
        const cols = [];
        const add = (head, width, cell, align) => cols.push({ head, width, cell, align });
        add('', MARK_WIDTH, (p) => (p.warnings.some((w) => HARD_WARNINGS.has(w.kind)) ? { canvas: warnSign() } : { text: '' }), 'center');
        add(t(messages, 'coord.col_name'), paper.name, (p) => ({ text: cut(p.name, paper.nameChars), bold: true }));
        if (hasLevel) {
            add(t(messages, 'coord.col_level'), paper.level, (p) => {
                const option = model.experience.options[p.level];
                return { text: option ? pick(optionTexts(option), 'l', lang, true) : '–', fontSize: SIZE.small };
            });
        }
        if (hasTarget) add(t(messages, 'export_pdf.target'), NUM_WIDTH, (p) => ({ text: p.targetMin ? fmt(p.targetMin / 60) : '' }), 'right');
        add(t(messages, 'export_pdf.hours'), NUM_WIDTH, (p) => withBar(fmt(p.hours), hoursBar(p), NUM_WIDTH), 'right');
        add(t(messages, 'export_pdf.load'), NUM_WIDTH, (p) => withBar(fmt(p.load), loadBar(p), NUM_WIDTH), 'right');
        if (hasTarget) {
            add(t(messages, 'export_pdf.load_target'), REL_WIDTH,
                (p) => (p.targetMin ? withBar(Math.round(p.load / (p.targetMin / 60) * 100) + ' %', relBar(p), REL_WIDTH) : { text: '' }), 'right');
        }
        if (hasAttendance) add(t(messages, 'coord.col_present'), paper.attendance, (p) => ({ text: attendanceText(p, lang, tr), fontSize: SIZE.small }));
        for (const field of fields) {
            add(cut(pick(field, 'label', lang, true), paper.headChars), fieldWidth,
                (p) => ({ text: fieldValue(p, field, lang, fmt, messages, paper.textChars), fontSize: SIZE.small }));
        }
        add(t(messages, 'coord.col_warnings'), warnWidth, (p) => warningCell(p, tr), 'left');
        add(t(messages, 'export_pdf.wishes_open'), WISH_WIDTH, (p) => ({ text: p.wishesOpen ? String(p.wishesOpen) : '' }), 'right');
        add(t(messages, 'export_pdf.wishes_declined'), WISH_WIDTH, (p) => ({ text: p.wishesDeclined ? String(p.wishesDeclined) : '' }), 'right');

        const body = [cols.map((c) => ({
            text: c.head, bold: true, fontSize: SIZE.body, color: 'white', alignment: c.align || 'left',
        }))];
        for (const person of persons) {
            body.push(cols.map((c) => ({ alignment: c.align || 'left', ...c.cell(person) })));
        }

        content.push(header({ planTitle, logoSvg, messages }));
        content.push(...legend({ sort, cutFields, tr }));
        content.push({
            table: { headerRows: 1, dontBreakRows: true, widths: cols.map((c) => c.width), body },
            layout: { ...tableLayout, fillColor: (row) => (row === 0 ? GRAY.line : row % 2 === 0 ? GRAY.zebra : null) },
        });
    }

    return {
        info: { title: planTitle + ' – ' + t(messages, 'export_pdf.person_list_doc') },
        pageSize: paper.size,
        pageOrientation: 'landscape',
        pageMargins: PAGE_MARGIN,
        defaultStyle: { font: 'Roboto', fontSize: SIZE.body },
        footer: footer(messages, exportStamp(data, lang), {
            docType: t(messages, 'export_pdf.person_list_doc'), eventTitle: planTitle, page: ['A4', 'landscape'],
            pageKey: 'export_pdf.page',
        }),
        content,
    };
}

/** Experience option {de, en} as an object `pick` can read ("l_de", "l_en"). */
function optionTexts(option) {
    return { l_de: option.de, l_en: option.en };
}

function header({ planTitle, logoSvg, messages }) {
    return {
        columns: [
            ...(logoSvg ? [{ svg: logoSvg, width: 18, margin: [0, 3, 0, 0] }, { text: '', width: 10 }] : []),
            { text: t(messages, 'export_pdf.person_list_title'), bold: true, fontSize: SIZE.title, width: '*' },
            { text: planTitle, fontSize: SIZE.large, alignment: 'right', width: 'auto', margin: [0, 6, 0, 0] },
        ],
        margin: [0, 0, 0, 8],
    };
}

function legend({ sort, cutFields, tr }) {
    const parts = [
        tr(sort === 'load' ? 'export_pdf.sorted_load' : 'export_pdf.sorted_name'),
        tr('export_pdf.person_list_legend'),
    ];
    if (cutFields > 0) parts.push(tr('export_pdf.fields_cut', { count: cutFields }));
    const style = { fontSize: SIZE.small, color: GRAY.line };
    return [
        { text: parts.join('   ·   '), ...style, margin: [0, -2, 0, 2] },
        {
            columns: [
                { canvas: warnSign(), width: 12 },
                { text: tr('export_pdf.person_list_legend_warn'), ...style, width: 'auto', noWrap: true },
                { text: '', width: 16 },
                { canvas: scaleSample(), width: 64 },
                { text: tr('export_pdf.person_list_legend_bar'), ...style, width: '*' },
            ],
            margin: [0, 0, 0, 6],
        },
    ];
}

/** Warning triangle with exclamation mark, drawn as vector shapes (hard warnings). */
function warnSign() {
    return [
        { type: 'polyline', closePath: true, lineWidth: 1, lineColor: ALERT.high, color: null,
            points: [{ x: 4.5, y: 1 }, { x: 8.5, y: 8.5 }, { x: 0.5, y: 8.5 }] },
        { type: 'line', x1: 4.5, y1: 3.6, x2: 4.5, y2: 6, lineWidth: 1, lineColor: INK },
        { type: 'ellipse', x: 4.5, y: 7.3, r1: 0.6, r2: 0.6, color: INK },
    ];
}

/** Bar of a value against its target: share capped at 1, `over` above 100 %, `level` 0/1 of the over steps. */
function targetBar(ratio) {
    return { ratio: Math.min(1, ratio), over: ratio > 1.0005, level: ratio > 1.25 ? 1 : 0 };
}

/** Shade of the value bar by share (four blue steps, darker = more; the length carries the same information). */
function scaleColor(share) {
    return SCALE[Math.min(SCALE.length - 1, Math.floor(share * SCALE.length))];
}

/** Bar shapes at the given width; over target: orange, black outline, end tick above and below the bar. */
function barShapes(bar, width) {
    const full = width - 2;
    if (!bar.over) {
        return [{ type: 'rect', x: 0, y: 1, w: Math.max(1, Math.round(full * bar.ratio)), h: BAR_HEIGHT, color: scaleColor(bar.ratio) }];
    }
    return [
        { type: 'rect', x: 0, y: 1, w: full, h: BAR_HEIGHT, color: OVER[bar.level], lineColor: INK, lineWidth: 0.7 },
        { type: 'line', x1: full + 1, y1: 0, x2: full + 1, y2: BAR_HEIGHT + 2, lineWidth: 1.2, lineColor: INK },
    ];
}

/** Value with a thin bar below (see barShapes). */
function withBar(text, bar, width) {
    return { stack: [{ text }, { canvas: barShapes(bar, width), margin: [0, 0, 0, 0] }] };
}

/** Legend sample: four blue steps of growing length, next to them a bar over target. */
function scaleSample() {
    return [
        ...SCALE.map((color, i) => ({ type: 'rect', x: 0, y: i * 2.5, w: 6 + i * 7, h: 1.8, color })),
        ...barShapes({ over: true, level: 1 }, 24).map((sh) => ({ ...sh, x: sh.x === undefined ? undefined : sh.x + 36, y: sh.y === undefined ? undefined : sh.y + 3, x1: sh.x1 === undefined ? undefined : sh.x1 + 36, x2: sh.x2 === undefined ? undefined : sh.x2 + 36, y1: sh.y1 === undefined ? undefined : sh.y1 + 3, y2: sh.y2 === undefined ? undefined : sh.y2 + 3 })),
    ];
}

/** "Fr 11.07. 16:00" of a floating date. */
function dayTime(d, lang) {
    return formatDate(d, lang, { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' ' + formatTime(d, lang);
}

function attendanceText(person, lang, tr) {
    const { from, until } = person.attendance;
    if (from && until) return tr('coord.attendance_range', { from: dayTime(from, lang), until: dayTime(until, lang) });
    if (from) return tr('coord.attendance_from', { from: dayTime(from, lang) });
    if (until) return tr('coord.attendance_until', { until: dayTime(until, lang) });
    return '';
}

/** Value of a person field as text; empty if not set. */
function fieldValue(person, field, lang, fmt, messages, textChars) {
    const v = person.row?.values?.[field.id];
    if (v === undefined || v === null || v === '') return '';
    if (field.kind === 'choice') {
        const option = (field.options || []).find((o) => o.id === v);
        return option ? (lang === 'de' ? option.de || option.en : option.en || option.de) : '';
    }
    if (field.kind === 'boolean') return v ? t(messages, 'coord.yes') : '';
    if (field.kind === 'number') return fmt(Number(v));
    return cut(String(v), textChars);
}

/** One line per kind of warning, repeated ones counted. */
function warningCell(person, tr) {
    const kinds = new Map();
    for (const w of person.warnings) {
        const entry = kinds.get(w.kind) || { count: 0, minutes: null };
        entry.count++;
        if (w.kind === 'rest') entry.minutes = entry.minutes === null ? w.minutes : Math.min(entry.minutes, w.minutes);
        if (w.kind === 'day') entry.minutes = Math.max(entry.minutes ?? 0, w.minutes || 0);
        kinds.set(w.kind, entry);
    }
    if (kinds.has('overlap')) kinds.delete('rest'); // overlapping shifts imply a zero break
    const lines = [];
    for (const [kind, { count, minutes }] of kinds) {
        const params = {};
        if (kind === 'rest') params.duration = Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0');
        if (kind === 'day') params.hours = String(Math.round(minutes / 6) / 10);
        const hard = HARD_WARNINGS.has(kind);
        lines.push({
            columns: [
                { canvas: hard ? warnSign() : [], width: 11 },
                {
                    text: tr('coord.warn_' + kind, params) + (count > 1 && kind !== 'over_target' && kind !== 'under_target' ? ' ×' + count : ''),
                    fontSize: SIZE.small, width: '*',
                },
            ],
            columnGap: 0,
        });
    }
    return { stack: lines };
}
