// Import of people from a CSV file or pasted text: reading the table, guessing the columns and
// converting the cells to the body of POST /people/import. Pure functions, no DOM, no Alpine.

import { parseDateTime, serializeDateTime } from '../datetime.js';
import { personKey } from '../stats/compute.js';

export const MAX_PEOPLE = 500;
const MAX_NAME = 20;
const MAX_TEXT = 200;
const YES = ['ja', 'j', 'yes', 'y', 'x', '1', 'true'];
const NO = ['nein', 'n', 'no', '0', 'false'];

/** UTF-8 (with or without BOM), else Windows-1252 as written by Excel. */
export function decodeText(bytes) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

/** The delimiter that occurs most often in the first line, outside quotes: tab, ";" or ",". */
function delimiterOf(text) {
    const count = { '\t': 0, ';': 0, ',': 0 };
    let quoted = false;
    for (const c of text) {
        if (c === '"') quoted = !quoted;
        else if (!quoted && c === '\n') break;
        else if (!quoted && c in count) count[c]++;
    }
    return Object.keys(count).reduce((best, c) => (count[c] > count[best] ? c : best));
}

/**
 * CSV text -> [{line, cells}] with trimmed cells; line is the line the row starts on.
 * Rows without any content are left out.
 */
export function parseTable(input) {
    const text = String(input).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const delimiter = delimiterOf(text.replace(/^\s*\n/, ''));
    const rows = [];
    let cells = [];
    let cell = '';
    let quoted = false;
    let line = 1;
    let start = 1;
    const endRow = () => {
        cells.push(cell.trim());
        if (cells.some(Boolean)) rows.push({ line: start, cells });
        cells = [];
        cell = '';
    };
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === '\n') line++;
        if (quoted) {
            if (c !== '"') cell += c;
            else if (text[i + 1] === '"') cell += text[++i];
            else quoted = false;
        } else if (c === '"' && !cell.trim()) {
            quoted = true;
            cell = '';
        } else if (c === delimiter) {
            cells.push(cell.trim());
            cell = '';
        } else if (c === '\n') {
            endRow();
            start = line;
        } else cell += c;
    }
    endRow();
    return rows;
}

const normalise = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function targetFor(header, targets) {
    const wanted = normalise(header);
    return targets.find((t) => wanted && t.names.some((n) => normalise(n) === wanted));
}

/**
 * Separates the header row. A table with several columns always has one; a single column only if
 * its first cell is a name heading (otherwise it is a plain list of names).
 */
export function splitHeader(rows, targets) {
    const width = rows.reduce((n, r) => Math.max(n, r.cells.length), 0);
    const hasHeader = rows.length > 0 && (width > 1 || targetFor(rows[0].cells[0], targets)?.key === 'name');
    return { width, header: hasHeader ? rows[0].cells : null, rows: hasHeader ? rows.slice(1) : rows };
}

/** Target key per column ("" = not imported), matched by header; every target at most once. */
export function guessMapping(table, targets) {
    if (!table.header) return ['name'];
    const used = new Set();
    return Array.from({ length: table.width }, (_, i) => {
        const key = targetFor(table.header[i] || '', targets)?.key;
        if (!key || used.has(key)) return '';
        used.add(key);
        return key;
    });
}

/** "23.05.2026 10:00" or ISO, the time optional -> API date time, or null. */
function dateTime(cell, fallbackTime) {
    let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?$/.exec(cell);
    let parts = m && [m[3], m[2], m[1], m[4], m[5]];
    if (!m) {
        m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?)?$/.exec(cell);
        parts = m && m.slice(1);
    }
    if (!parts) return null;
    const [y, mo, d, h, min] = parts;
    const pad = (v) => String(v).padStart(2, '0');
    const time = h === undefined ? fallbackTime : `${pad(h)}:${min}`;
    const iso = `${y}-${pad(mo)}-${pad(d)}T${time}:00`;
    const date = parseDateTime(iso);
    // Rejects overflowing values such as 31.02.
    return date && serializeDateTime(date) === iso ? iso : null;
}

/** Converts a non-empty cell; undefined if it does not fit the target. */
function convert(cell, target) {
    const lower = cell.toLowerCase();
    switch (target.kind) {
    case 'choice':
        return target.field.options.find((o) => [o.de, o.en].some((t) => t && t.toLowerCase() === lower))?.id;
    case 'boolean':
        if (YES.includes(lower)) return true;
        return NO.includes(lower) ? null : undefined; // "no" removes the value
    case 'number':
        return /^-?\d+([.,]\d)?$/.test(cell) ? Number(cell.replace(',', '.')) : undefined;
    case 'hours':
        return /^\d+([.,]\d+)?$/.test(cell) ? Math.round(Number(cell.replace(',', '.')) * 60) : undefined;
    case 'from':
        return dateTime(cell, '00:00') ?? undefined;
    case 'until':
        return dateTime(cell, '23:59') ?? undefined;
    default:
        return cell.length <= MAX_TEXT ? cell : undefined;
    }
}

const PROPERTY = { hours: 'target_minutes', from: 'available_from', until: 'available_until', long: 'prefers_long_days' };

/**
 * Data rows -> {people: [{line, cells, data, errors}], errors: [{line, type, value, key}]}.
 * Empty cells are left out of data, so the stored value stays.
 */
export function convertRows(rows, mapping, targets) {
    const byKey = new Map(targets.map((t) => [t.key, t]));
    const seen = new Set();
    const errors = [];
    const people = rows.map(({ line, cells }) => {
        const own = [];
        const data = { name: '' };
        mapping.forEach((key, i) => {
            const target = byKey.get(key);
            const cell = cells[i] || '';
            if (!target) return;
            if (target.kind === 'name') {
                data.name = cell.replace(/\s+/g, ' ').trim();
                return;
            }
            if (!cell) return;
            let value = convert(cell, target);
            if (target.kind === 'long') value = YES.includes(cell.toLowerCase()) ? true : NO.includes(cell.toLowerCase()) ? false : undefined;
            if (value === undefined) own.push({ line, type: 'value', value: cell, key });
            else if (target.field) (data.values ||= {})[target.field.id] = value;
            else data[PROPERTY[target.kind]] = value;
        });
        const id = personKey(data.name);
        if (!data.name) own.push({ line, type: 'no_name' });
        else if ([...data.name].length > MAX_NAME) own.push({ line, type: 'name_long', value: data.name });
        else if (seen.has(id)) own.push({ line, type: 'duplicate', value: data.name });
        seen.add(id);
        errors.push(...own);
        return { line, cells, data, errors: own };
    });
    return { people, errors };
}

/** Whether importing data changes the stored row of a person (null: no row yet). */
export function changesPerson(data, row) {
    for (const [id, v] of Object.entries(data.values || {})) {
        if ((row?.values?.[id] ?? null) !== v) return true;
    }
    for (const prop of ['target_minutes', 'available_from', 'available_until', 'prefers_long_days']) {
        if (prop in data && data[prop] !== (row?.[prop] ?? (prop === 'prefers_long_days' ? false : null))) return true;
    }
    return false;
}
