/**
 * Import of program items (talks, acts) from a pasted or uploaded table or from simple lines:
 * reading, matching against the stored items and building the batch requests. Pure functions, no DOM.
 *
 *     const parsed = parseProgram(text, ctx);           // or parseProgram(text, ctx, chosenMapping)
 *     const preview = previewProgram(parsed, items, ctx);
 *     const requests = programRequests(preview, { deleteMissing });
 *
 * Line form, one item per line:
 *
 *     DAY TIME TITLE [@TYPE ...]       1 14:00-14:45 Keynote @Stage     18.7. 15:00+90m Panel @Stage,Tech
 *     [@TYPE ...]                      types for the following lines ("[]" resets)
 *     # comment
 *
 * Days and times are those of shift-text-parse.js (a day number or weekday is a logical day, a date is
 * the calendar date). All times are floating event times (see datetime.js).
 */
import { parseDate, parseDateTime, serializeDate, addDays, logicalDay, dateKey } from './datetime.js';
import { parseTable, splitHeader, guessMapping } from './coordinate/import-parse.js';
import { parseShiftText } from './shift-text-parse.js';
import { coverage } from './program.js';

/** Limit of one batch request and of one imported list. */
export const PROGRAM_BATCH = 500;
const MAX_TITLE = 150;
const MAX_DESCRIPTION = 5000;
const MAX_LINK = 2048;
const MAX_LINK_LABEL = 60;
const MAX_EXTERNAL_ID = 200;
const MAX_MINUTES = 7 * 1440;

/** Columns a table can be mapped to; `names` are the recognised headings. */
export const PROGRAM_TARGETS = [
    { key: 'external_id', names: ['ID', 'external_id', 'External ID', 'Externe ID', 'UID', 'GUID', 'Code'] },
    { key: 'day', names: ['Tag', 'Day', 'Datum', 'Date'] },
    { key: 'start', names: ['Beginn', 'Start', 'Von', 'From', 'Uhrzeit', 'Zeit', 'Time', 'Startzeit', 'Start time', 'start_time'] },
    { key: 'end', names: ['Ende', 'End', 'Bis', 'To', 'Until', 'Endzeit', 'End time', 'end_time'] },
    { key: 'duration', names: ['Dauer', 'Duration', 'Minuten', 'Minutes', 'Dauer (Minuten)', 'Duration (minutes)', 'Länge', 'Length'] },
    { key: 'title', names: ['Titel', 'Title', 'Name', 'Programmpunkt', 'Talk', 'Act', 'Session'] },
    { key: 'title_de', names: ['Titel (Deutsch)', 'Titel DE', 'Title (German)', 'title_de'] },
    { key: 'title_en', names: ['Titel (Englisch)', 'Titel EN', 'Title (English)', 'title_en'] },
    { key: 'types', names: ['Schichttypen', 'Schichttyp', 'Typ', 'Type', 'Types', 'Shift type', 'Shift types', 'Raum', 'Room', 'Bühne', 'Stage', 'Ort', 'Location'] },
    { key: 'link', names: ['Link', 'URL', 'link_url'] },
    { key: 'link_label_de', names: ['Linkbeschriftung (Deutsch)', 'Linkbeschriftung DE', 'Link label (German)', 'link_label_de'] },
    { key: 'link_label_en', names: ['Linkbeschriftung (Englisch)', 'Linkbeschriftung EN', 'Link label (English)', 'link_label_en'] },
    { key: 'link2', names: ['Link 2', 'URL 2', 'link2_url'] },
    { key: 'link2_label_de', names: ['Linkbeschriftung 2 (Deutsch)', 'Linkbeschriftung 2 DE', 'Link label 2 (German)', 'link2_label_de'] },
    { key: 'link2_label_en', names: ['Linkbeschriftung 2 (Englisch)', 'Linkbeschriftung 2 EN', 'Link label 2 (English)', 'link2_label_en'] },
    { key: 'description', names: ['Beschreibung', 'Description', 'Abstract'] },
    { key: 'description_de', names: ['Beschreibung (Deutsch)', 'Beschreibung DE', 'Description (German)', 'description_de'] },
    { key: 'description_en', names: ['Beschreibung (Englisch)', 'Beschreibung EN', 'Description (English)', 'description_en'] },
];

const WEEKDAYS = [
    ['so', 'sonntag', 'sun', 'sunday'], ['mo', 'montag', 'mon', 'monday'], ['di', 'dienstag', 'tue', 'tuesday'],
    ['mi', 'mittwoch', 'wed', 'wednesday'], ['do', 'donnerstag', 'thu', 'thursday'],
    ['fr', 'freitag', 'fri', 'friday'], ['sa', 'samstag', 'sat', 'saturday'],
];
const DAY_WORD = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}(?:\.(?:\d{4}|\d{2})?)?|\d{1,3})$/;
const CLOCK = String.raw`\d{1,2}(?::\d{2})?`;
const ENTRY_LINE = new RegExp(
    String.raw`^(.+?)\s+(${CLOCK})(?:\s*[-–—]\s*(${CLOCK})|\s*\+\s*(\d+(?::\d{2}|h(?:\d+m?)?|m(?:in)?)?))?(?=\s|$)(.*)$`,
);
const MENTION = /(^|\s)@([^\s@,|]+(?:,\s*@?[^\s@,|]+)*)/g;

/** A name as written by the user: case, spaces and punctuation do not count. */
const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const titleKey = s => norm(s) || String(s || '').trim().toLowerCase();

// --- days and times ---------------------------------------------------------

/** "Sa", "Saturday" -> {day} as a day number of the plan, or {error}. null if it is not a weekday. */
function weekday(word, ctx) {
    const wanted = word.toLowerCase().replace(/[.,]+$/, '');
    const index = WEEKDAYS.findIndex(names => names.includes(wanted));
    if (index < 0) return null;
    const hits = [];
    const end = parseDate(ctx.endDate);
    for (let d = parseDate(ctx.startDate), n = 1; d <= end; d = addDays(d, 1), n++) {
        if (d.getUTCDay() === index) hits.push(String(n));
    }
    if (hits.length === 1) return { day: hits[0] };
    return { error: hits.length ? 'ambiguous_day' : 'bad_day' };
}

/** A day cell -> {day} as understood by parseShiftText, or {error}. */
function dayWord(text, ctx) {
    const value = text.trim().replace(/,$/, '');
    const [first, ...rest] = value.split(/[\s,]+/);
    const found = weekday(first, ctx);
    // "Sa 18.7.": the date counts
    if (found && rest.length) return dayWord(rest.join(' '), ctx);
    if (found) return found;
    return DAY_WORD.test(value) ? { day: value } : { error: 'bad_day' };
}

/** "14", "14.00", "14:00:00", "14:00 Uhr" -> "14:00", or null. */
function clockText(text) {
    const m = /^(\d{1,2})(?:[:.h](\d{2})(?::00)?)?(?:\s*(?:uhr|h))?$/i.exec(text.trim());
    if (!m) return null;
    const hours = +m[1];
    const minutes = +(m[2] || 0);
    return minutes < 60 && (hours < 24 || (hours === 24 && !minutes)) ? `${hours}:${m[2] || '00'}` : null;
}

/** "45", "45 min", "1:30", "1h30", "90m" -> the form of parseShiftText, or null. */
function durationText(text) {
    const value = text.toLowerCase().replace(/\s+/g, '').replace(/(minuten|minutes|mins)$/, 'm');
    if (/^\d+$/.test(value)) return `${value}m`;
    return /^(\d+:[0-5]\d|\d+h(\d+m?)?|\d+m(in)?)$/.test(value) ? value : null;
}

/** Splits "2027-07-18T14:00", "18.7. 14:00" or "14:00" into day ("" if none) and time. */
function splitDateTime(cell) {
    const parts = cell.trim().replace(/\s*uhr$/i, '').split(/(?<=\d{4}-\d{2}-\d{2})T|,?\s+/);
    const time = parts.pop();
    return { day: parts.join(' '), time };
}

/**
 * Start and length through the grammar of the shift text input.
 * @returns {{start_time: string, duration: number}|{error: string}}
 */
function resolveTimes(day, times, ctx) {
    const result = parseShiftText(`${day} ${times}`, {
        startDate: ctx.startDate, endDate: ctx.endDate, boundary: ctx.boundary, types: [], typeId: 1, required: 1,
    });
    const code = result.errors[0]?.code;
    if (code) {
        const keys = { days: 'bad_day', outside: 'outside', duration: 'bad_duration', same: 'bad_end' };
        return { error: keys[code] || 'bad_time' };
    }
    const shift = result.shifts[0];
    return { start_time: `${shift.date}T${shift.time}:00`, duration: shift.duration };
}

/**
 * The time of one item from the texts of day, start and end or duration.
 * @param {(key: string, value?: string) => void} fail
 */
function readTime({ day, start, end, duration }, ctx, fail) {
    if (!start) return fail('no_start');
    const from = splitDateTime(start);
    const startText = from.day || day;
    if (!startText) return fail('no_day');
    const startDay = dayWord(startText, ctx);
    if (startDay.error) return fail(startDay.error, startText);
    const startClock = clockText(from.time);
    if (!startClock) return fail('bad_time', from.time);

    let times;
    let endsAt = null;
    if (end) {
        const to = splitDateTime(end);
        const endClock = clockText(to.time);
        if (!endClock) return fail('bad_time', to.time);
        if (to.day) {
            // An end with a date: the length is the difference, which may exceed a day
            const endDay = dayWord(to.day, ctx);
            if (endDay.error) return fail(endDay.error, to.day);
            const later = { ...ctx, endDate: serializeDate(addDays(parseDate(ctx.endDate), 31)) };
            const resolved = resolveTimes(endDay.day, `${endClock}+1m`, later);
            if (resolved.error) return fail('bad_end', end);
            endsAt = parseDateTime(resolved.start_time);
            times = `${startClock}+1m`;
        } else {
            times = `${startClock}-${endClock}`;
        }
    } else {
        if (!duration) return fail('no_end');
        const length = durationText(duration);
        if (!length) return fail('bad_duration', duration);
        times = `${startClock}+${length}`;
    }

    const result = resolveTimes(startDay.day, times, ctx);
    if (result.error) {
        const value = { bad_day: startText, outside: startText, bad_duration: duration, bad_end: end }[result.error];
        return fail(result.error, value ?? start);
    }
    if (endsAt) {
        result.duration = (endsAt - parseDateTime(result.start_time)) / 60000;
        if (result.duration < 1 || result.duration > MAX_MINUTES) return fail('bad_end', end);
    }
    return result;
}

// --- shift types ------------------------------------------------------------

/** Names -> sorted type IDs; reports unknown and ambiguous names. */
function typeIds(names, ctx, fail) {
    const ids = new Set();
    for (const name of names) {
        const hits = ctx.types.filter(t => [t.title_de, t.title_en].some(n => n && norm(n) === norm(name)));
        if (!norm(name) || !hits.length) fail('unknown_type', name);
        else if (hits.length > 1) fail('ambiguous_type', name);
        else ids.add(hits[0].id);
    }
    return [...ids].sort((a, b) => a - b);
}

/** A table cell: the whole text if it is one type name, else a list separated by ",", ";" or "@". */
function typeNames(cell, ctx) {
    const whole = ctx.types.some(t => [t.title_de, t.title_en].some(n => n && norm(n) === norm(cell)));
    return whole ? [cell] : cell.split(/[,;@]/).map(s => s.trim()).filter(Boolean);
}

// --- entries ----------------------------------------------------------------

/** Checks of the values the server would reject. */
function checkValues(data, fail) {
    if (![data.title, data.title_de, data.title_en].some(Boolean)) fail('no_title');
    for (const key of ['title', 'title_de', 'title_en']) {
        if (data[key] && [...data[key]].length > MAX_TITLE) fail('title_long', data[key]);
    }
    for (const key of ['description', 'description_de', 'description_en']) {
        if (data[key] && [...data[key]].length > MAX_DESCRIPTION) fail('description_long');
    }
    for (const key of ['link_label_de', 'link_label_en', 'link2_label_de', 'link2_label_en']) {
        if (data[key] && [...data[key]].length > MAX_LINK_LABEL) fail('link_label_long', data[key]);
    }
    for (const url of [data.link_url, data.link2_url].filter(Boolean)) {
        let ok = !/\s/.test(url) && [...url].length <= MAX_LINK && /^https?:\/\/[^/]/i.test(url);
        try {
            ok = ok && Boolean(new URL(url).host);
        } catch (e) {
            ok = false;
        }
        if (!ok) fail('bad_link', url);
    }
    if (data.external_id && [...data.external_id].length > MAX_EXTERNAL_ID) fail('external_id_long', data.external_id);
}

/** One item: `raw` holds the texts, `names` the type names or null if the input says nothing. */
function entry(line, raw, names, ctx) {
    const errors = [];
    const fail = (key, value = '') => {
        errors.push({ key, value });
    };
    const data = {};
    for (const key of ['external_id', 'title', 'title_de', 'title_en', 'description', 'description_de', 'description_en', 'link_label_de', 'link_label_en', 'link2_label_de', 'link2_label_en']) {
        if (raw[key]) data[key] = raw[key];
    }
    if (raw.link) data.link_url = raw.link;
    if (raw.link2) data.link2_url = raw.link2;
    Object.assign(data, readTime(raw, ctx, fail));
    if (names?.length) data.type_ids = typeIds(names, ctx, fail);
    checkValues(data, fail);
    return { line, data, errors };
}

function tableEntry(row, mapping, ctx) {
    const raw = {};
    mapping.forEach((key, i) => {
        if (key && row.cells[i]) raw[key] = row.cells[i];
    });
    return entry(row.line, raw, raw.types ? typeNames(raw.types, ctx) : null, ctx);
}

function lineEntries(text, ctx) {
    const entries = [];
    let defaults = null;
    String(text).split(/\r\n?|\n/).forEach((value, index) => {
        const line = index + 1;
        let rest = value.trim();
        if (!rest || rest.startsWith('#')) return;
        const names = [];
        const takeMentions = s => s.replace(MENTION, (all, before, list) => {
            names.push(...list.split(',').map(n => n.trim().replace(/^@/, '')));
            return before;
        });
        if (rest.startsWith('[')) {
            const m = /^\[(.*)\]$/.exec(rest);
            const leftover = m && takeMentions(m[1]).replace(/[\s,]/g, '');
            const unknown = [];
            typeIds(names, ctx, (key, name) => unknown.push({ key, value: name }));
            if (!m || leftover) unknown.push({ key: 'bad_line', value: rest });
            if (unknown.length) entries.push({ line, data: {}, errors: unknown });
            defaults = names.length ? names : null;
            return;
        }
        rest = takeMentions(rest).replace(/\s+/g, ' ').trim();
        const m = ENTRY_LINE.exec(rest);
        if (!m) {
            entries.push({ line, data: {}, errors: [{ key: 'bad_line', value: value.trim() }] });
            return;
        }
        const [, day, start, end, duration, title] = m;
        // Unknown default names are reported once, at the default line
        const own = names.length ? names : defaults?.filter(n => ctx.types.some(t => [t.title_de, t.title_en].some(x => x && norm(x) === norm(n))));
        entries.push(entry(line, { day, start, end, duration, title: title.trim() }, own, ctx));
    });
    return entries;
}

// --- format detection -------------------------------------------------------

/** Column keys of a table without recognised headings, guessed from the cells. */
function guessByContent(rows, width, ctx) {
    const mapping = new Array(width).fill('');
    const take = (key, test) => {
        const i = mapping.findIndex((used, col) => {
            const cells = rows.map(r => r.cells[col]).filter(Boolean);
            return !used && cells.length && cells.every(test);
        });
        if (i >= 0) mapping[i] = key;
        return i >= 0;
    };
    const isDay = c => !dayWord(c, ctx).error && !/^\d{1,3}$/.test(c);
    const isTime = c => /[:.]\d{2}/.test(c) && Boolean(clockText(splitDateTime(c).time));
    take('day', isDay);
    take('start', isTime);
    if (!take('end', isTime)) take('duration', c => Boolean(durationText(c)));
    take('link', c => /^https?:\/\//i.test(c));
    take('link2', c => /^https?:\/\//i.test(c));
    take('types', c => typeNames(c, ctx).every(n => ctx.types.some(t => [t.title_de, t.title_en].some(x => x && norm(x) === norm(n)))));
    take('title', c => /\p{L}/u.test(c));
    return mapping;
}

/** The table of the text, or null if it is meant as lines. */
function detectTable(text, ctx) {
    const first = String(text).split(/\r\n?|\n/).map(s => s.trim()).find(s => s && !s.startsWith('#'));
    if (!first || first.startsWith('[')) return null;
    const rows = parseTable(text);
    const headings = guessMapping({ width: rows[0].cells.length, header: rows[0].cells }, PROGRAM_TARGETS);
    const known = headings.filter(Boolean).length;
    if (known >= 2 && headings.some(k => k === 'start' || k.startsWith('title'))) {
        const table = splitHeader(rows, PROGRAM_TARGETS);
        return { ...table, mapping: guessMapping(table, PROGRAM_TARGETS) };
    }
    const delimited = first.includes('\t') || first.includes(';') || first.split(',').length > 2;
    if (!delimited || ENTRY_LINE.test(first.split(/[\t;]/)[0])) return null;
    const width = rows.reduce((n, r) => Math.max(n, r.cells.length), 0);
    // A first row without any digit is a header with unknown headings
    const header = rows.length > 1 && !rows[0].cells.some(c => /\d/.test(c)) ? rows[0].cells : null;
    const body = header ? rows.slice(1) : rows;
    return { width, header, rows: body, mapping: header ? guessMapping({ width, header }, PROGRAM_TARGETS) : guessByContent(body, width, ctx) };
}

/**
 * Reads the text.
 *
 * @param {string} text pasted text or file content (see decodeText in coordinate/import-parse.js)
 * @param {object} ctx
 * @param {string} ctx.startDate plan start "YYYY-MM-DD"
 * @param {string} ctx.endDate plan end "YYYY-MM-DD"
 * @param {number} ctx.boundary day boundary in minutes after midnight
 * @param {boolean} ctx.multilingual
 * @param {{id: number, title_de: string, title_en: string, shifts?: object[]}[]} ctx.types shift types
 * @param {number|null} [ctx.defaultTypeId] type of new items without one
 * @param {string[]} [mapping] target key per column ("" = ignored), replaces the guess (tables only)
 * @returns {{format: 'empty'|'table'|'lines', width: number, header: string[]|null, mapping: string[],
 *     missing: ('start'|'title')[], entries: {line: number, data: object, errors: {key: string, value: string}[]}[]}}
 */
export function parseProgram(text, ctx, mapping) {
    const empty = { format: 'empty', width: 0, header: null, mapping: [], missing: [], entries: [] };
    const source = String(text || '').replace(/^\uFEFF/, '');
    if (!source.trim()) return empty;
    const table = detectTable(source, ctx);
    if (!table) {
        const entries = lineEntries(source, ctx);
        return entries.length ? { ...empty, format: 'lines', entries } : empty;
    }
    const chosen = mapping || table.mapping;
    const missing = [];
    if (!chosen.includes('start')) missing.push('start');
    if (!chosen.some(k => k.startsWith('title'))) missing.push('title');
    const entries = missing.length ? [] : table.rows.map(row => tableEntry(row, chosen, ctx));
    return { format: 'table', width: table.width, header: table.header, mapping: chosen, missing, entries };
}

// --- matching and preview ---------------------------------------------------

/** Undoes the entity escaping of stored descriptions, for comparison and editing. */
export function plain(text) {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    return String(text || '')
        .replace(/&(#\d+|amp|lt|gt|quot|apos);/g, (all, e) => (e[0] === '#' ? String.fromCodePoint(+e.slice(1)) : named[e]))
        .replace(/\r\n?/g, '\n')
        .trim();
}

/**
 * The values of a field pair (title, description) after the import. A column for one language wins.
 * The column without language fills new items; on stored items it only replaces the texts if it matches
 * neither language, so translations survive a re-import.
 */
function localised(data, field, old, multilingual) {
    const generic = data[field];
    const de = data[`${field}_de`];
    const en = data[`${field}_en`];
    const known = old && generic && [old[`${field}_de`], old[`${field}_en`]].some(v => plain(v) === plain(generic));
    const fresh = known ? undefined : generic;
    if (!multilingual) {
        return { [`${field}_de`]: old?.[`${field}_de`] ?? '', [`${field}_en`]: en ?? fresh ?? de ?? old?.[`${field}_en`] ?? '' };
    }
    return {
        [`${field}_de`]: de ?? fresh ?? old?.[`${field}_de`] ?? en ?? '',
        [`${field}_en`]: en ?? fresh ?? old?.[`${field}_en`] ?? de ?? '',
    };
}

const sameTypes = (a, b) => a.length === b.length && [...a].sort((x, y) => x - y).join() === [...b].sort((x, y) => x - y).join();

/** Link labels are optional: an empty stored label must not count as a translation to keep. */
function linkLabels(data, field, old, multilingual) {
    const kept = old && {
        [`${field}_de`]: old[`${field}_de`] || undefined,
        [`${field}_en`]: old[`${field}_en`] || undefined,
    };
    return localised(data, field, kept, multilingual);
}

/** The item after the import and the changed fields of a stored one. */
function merge(data, old, ctx) {
    const item = {
        start_time: data.start_time,
        duration: data.duration,
        ...localised(data, 'title', old, ctx.multilingual),
        ...localised(data, 'description', old, ctx.multilingual),
        link_url: data.link_url ?? old?.link_url ?? '',
        ...linkLabels(data, 'link_label', old, ctx.multilingual),
        link2_url: data.link2_url ?? old?.link2_url ?? '',
        ...linkLabels(data, 'link2_label', old, ctx.multilingual),
        external_id: data.external_id ?? old?.external_id ?? '',
        type_ids: data.type_ids ?? old?.type_ids ?? (ctx.defaultTypeId ? [ctx.defaultTypeId] : []),
    };
    const patch = {};
    if (old) {
        for (const [key, value] of Object.entries(item)) {
            let same;
            if (key === 'type_ids') same = sameTypes(value, old.type_ids);
            else if (key.startsWith('description')) same = plain(value) === plain(old[key]);
            else same = value === (old[key] ?? '');
            if (!same) patch[key] = value;
        }
    }
    return { item, patch };
}

const titleKeys = source => [source.title, source.title_de, source.title_en].filter(Boolean).map(titleKey);
const sharesTitle = (data, item) => titleKeys(item).some(k => titleKeys(data).includes(k));

/** Stored item per entry: by external ID, then title and start, then title on the same day. */
function match(entries, existing, ctx) {
    const found = new Map();
    const taken = new Set();
    const assign = (e, item) => {
        found.set(e, item);
        taken.add(item.id);
    };
    const open = () => entries.filter(e => !found.has(e) && e.data.start_time);
    const dayOf = time => dateKey(logicalDay(parseDateTime(time), ctx.boundary));
    // An item that carries another external ID is a different item
    const fits = (e, item) => !taken.has(item.id) && !(e.data.external_id && item.external_id) && sharesTitle(e.data, item);

    for (const e of entries) {
        if (!e.data.external_id) continue;
        const item = existing.find(i => !taken.has(i.id) && i.external_id === e.data.external_id);
        if (item) assign(e, item);
    }
    // Same types first: the same title at the same time may exist once per room
    for (const strict of [true, false]) {
        for (const e of open()) {
            const item = existing.find(i => fits(e, i) && i.start_time === e.data.start_time
                && (!strict || !e.data.type_ids || sameTypes(e.data.type_ids, i.type_ids)));
            if (item) assign(e, item);
        }
    }
    const moved = [];
    for (const e of open()) {
        const candidates = existing.filter(i => fits(e, i) && dayOf(i.start_time) === dayOf(e.data.start_time));
        if (candidates.length !== 1) continue;
        const rivals = open().filter(other => fits(other, candidates[0]) && dayOf(other.data.start_time) === dayOf(candidates[0].start_time));
        if (rivals.length === 1) moved.push([e, candidates[0]]);
    }
    moved.forEach(([e, item]) => assign(e, item));
    return found;
}

/** Marks entries that name the same item twice. */
function duplicates(entries) {
    const seen = new Set();
    const result = new Map();
    for (const e of entries) {
        if (e.errors.length) continue;
        const { external_id: id, start_time: start, type_ids: types = [] } = e.data;
        const key = id ? `id ${id}` : `${titleKeys(e.data).join('|')} ${start} ${types.join()}`;
        if (seen.has(key)) {
            result.set(e, { key: id ? 'duplicate_id' : 'duplicate', value: id || e.data.title || e.data.title_en || e.data.title_de });
        }
        seen.add(key);
    }
    return result;
}

/**
 * Compares the parsed list with the stored items.
 *
 * `missing` are the stored items that are not in the list. If the list carries external IDs, only items
 * with an external ID count, so items added by hand stay.
 *
 * @param {ReturnType<typeof parseProgram>} parsed
 * @param {object[]} existing the items of GET /program
 * @param {object} ctx as for parseProgram
 * @returns {{rows: {line: number, status: 'error'|'new'|'changed'|'unchanged', errors: {key: string, value: string}[],
 *     id: number|null, previous: object|null, item: object|null, patch: object, changes: string[],
 *     gaps: ReturnType<typeof coverage>, noShift: boolean}[],
 *     counts: {new: number, changed: number, unchanged: number, error: number, noShift: number},
 *     missing: object[], tooMany: boolean, blocked: boolean}} error rows come first
 */
export function previewProgram(parsed, existing, ctx) {
    const tooMany = parsed.entries.length > PROGRAM_BATCH;
    const found = match(parsed.entries, existing, ctx);
    const double = duplicates(parsed.entries);
    const rows = parsed.entries.map(e => {
        let errors = double.has(e) ? [...e.errors, double.get(e)] : e.errors;
        const previous = found.get(e) || null;
        const complete = Boolean(e.data.start_time);
        const { item, patch } = complete ? merge(e.data, previous, ctx) : { item: null, patch: {} };
        const changes = Object.keys(patch);
        for (const key of ['link', 'link2']) {
            const label = item && (item[`${key}_label_en`] || item[`${key}_label_de`]);
            if (label && !item[`${key}_url`]) errors = [...errors, { key: 'label_without_link', value: label }];
        }
        let status = 'new';
        if (errors.length) status = 'error';
        else if (previous) status = changes.length ? 'changed' : 'unchanged';
        const gaps = item ? coverage(item, ctx.types) : [];
        const noShift = status !== 'error' && (!item.type_ids.length || gaps.length > 0);
        return { line: e.line, status, errors, id: previous?.id ?? null, previous, item, patch, changes, gaps, noShift };
    });
    rows.sort((a, b) => (b.status === 'error') - (a.status === 'error') || a.line - b.line);

    const counts = { new: 0, changed: 0, unchanged: 0, error: 0, noShift: 0 };
    for (const row of rows) {
        counts[row.status]++;
        if (row.noShift) counts.noShift++;
    }
    const withIds = parsed.entries.some(e => e.data.external_id);
    const taken = new Set([...found.values()].map(i => i.id));
    // Rows in error could not be matched reliably, and an empty list must not delete the program
    const missing = !rows.length || counts.error ? []
        : existing.filter(i => !taken.has(i.id) && (!withIds || i.external_id));
    const blocked = !rows.length || counts.error > 0 || tooMany || parsed.missing.length > 0;
    return { rows, counts, missing, tooMany, blocked };
}

const chunks = list => Array.from({ length: Math.ceil(list.length / PROGRAM_BATCH) },
    (_, i) => list.slice(i * PROGRAM_BATCH, (i + 1) * PROGRAM_BATCH));

/**
 * Bodies for /program/batch, to be sent in this order: POST each of `create`, PUT each of `update`,
 * DELETE each of `remove`. All lists are empty if the preview is blocked.
 *
 * @param {ReturnType<typeof previewProgram>} preview
 * @param {{deleteMissing?: boolean}} [options]
 * @returns {{create: {items: object[]}[], update: {items: object[]}[], remove: {ids: number[]}[]}}
 */
export function programRequests(preview, { deleteMissing = false } = {}) {
    if (preview.blocked) return { create: [], update: [], remove: [] };
    const create = preview.rows.filter(r => r.status === 'new').map(r => {
        const { external_id: externalId, ...item } = r.item;
        return externalId ? { ...item, external_id: externalId } : item;
    });
    const update = preview.rows.filter(r => r.status === 'changed').map(r => ({ id: r.id, ...r.patch }));
    const remove = deleteMissing ? preview.missing.map(i => i.id) : [];
    return {
        create: chunks(create).map(items => ({ items })),
        update: chunks(update).map(items => ({ items })),
        remove: chunks(remove).map(ids => ({ ids })),
    };
}
