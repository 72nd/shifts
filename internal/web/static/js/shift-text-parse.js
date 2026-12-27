// Parser for the text input of the "create several shifts" dialog. Pure functions, no DOM, no Alpine.
// The syntax follows Hubble's "add from text". One line makes shifts for one or several days:
//
//   DAYS TIMES [PEOPLE] [@TYPE ...] [| comment]
//   [PEOPLE @TYPE ...]   default for the following lines ("[]" resets)
//   # comment
//
// - DAYS (one word): day numbers of the plan ("1", "1-3", "1,3,5") or dates ("23.5.", "23.5.-25.5.",
//   "2026-05-23"). A day number is a logical day: a time before the day boundary is the night after it.
//   A date is the calendar date.
// - TIMES, separated by commas: "10-14", "10:00-13:50", "10:30+3:25" (start plus length: 3:25, 4h, 3h50,
//   90m), series "10:00 +4h x3 overlap 15m" and "10:00 +4h until 02:00".
// - PEOPLE: a number >= 0 (0 = placeholder), or -1 for unlimited.
// Every time makes one shift per day and shift type.

import { parseDate, serializeDate, toInputValue, addDays, addMinutes, logicalDay, daysBetween } from './datetime.js';

export const MAX_SHIFTS = 100; // the batch endpoint takes at most 100 shifts
export const MAX_COMMENT = 2000;
const MAX_SERIES = MAX_SHIFTS;
const DAY = 1440;

const DAY_ITEM = String.raw`\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}(?:\.(?:\d{4}|\d{2})?)?|\d{1,3}`;
// Days written with spaces ("1, 3", "1 - 3"), followed by a time
const SPACED_DAYS = new RegExp(String.raw`^\s*((?:${DAY_ITEM})(?:\s*[,\-–—]\s*(?:${DAY_ITEM}))+)(?=\s+\d)`);
const UHR = /^(\d{1,2}(:\d{2})?)?uhr$/i;
const CLOCK_H = /^(\d{1,2}(?::\d{2})?)h$/i;
const DAY_PART = new RegExp(`^(${DAY_ITEM})(?:[-–—](${DAY_ITEM}))?$`);
const LEX = /\s*(?:(@[^\s,|@]*)|(,)|(\+)|([-–—])|(until|overlap|bis|to)(?![\p{L}\p{N}])|([x×])(?=\s*\d)|(\d+(?:[:.]\d+)?(?:h(?:\d+m?)?|m(?:in)?)?)(?![\p{L}\p{N}])|([^\s,@+\-–—]+))/iuy;
const KINDS = ['type', 'comma', 'plus', 'dash', 'kw', 'kw', 'val', 'junk'];

const pad = (n) => String(n).padStart(2, '0');

/** A shift type name as written after "@": case, spaces and punctuation do not count. */
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** "Info Desk" -> "InfoDesk", the form the suggestions insert. */
export const typeWord = (name) => String(name || '').replace(/[^\p{L}\p{N}]/gu, '');

/** "10" or "10:30" -> minutes after midnight ("24:00" = 1440), or null. */
export function clock(text) {
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(text);
    if (!m) return null;
    const h = +m[1];
    const min = +(m[2] || 0);
    return min < 60 && (h < 24 || (h === 24 && min === 0)) ? h * 60 + min : null;
}

/** "3:25", "4h", "3h50", "90m" -> minutes (>= 1), or null. */
export function duration(text) {
    let m;
    let total = null;
    if ((m = /^(\d+):([0-5]\d)$/.exec(text))) total = +m[1] * 60 + +m[2];
    else if ((m = /^(\d+)h(?:(\d+)m?)?$/.exec(text))) total = +m[1] * 60 + +(m[2] || 0);
    else if ((m = /^(\d+)m(?:in)?$/.exec(text))) total = +m[1];
    return total > 0 && total <= 7 * DAY ? total : null;
}

/** "YYYY-MM-DD" -> Date, or null. Unlike parseDate silent: "31.2." is typed input, not a bug. */
function validDate(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    if (month < 1 || month > 12) return null;
    const date = addDays(parseDate(`${year}-${pad(month)}-01`), day - 1);
    return serializeDate(date) === iso ? date : null;
}

/** One day item -> floating Date at 00:00, or null. Dates without a year belong to the plan period. */
function dayItem(text, ctx) {
    const start = parseDate(ctx.startDate);
    if (/^\d{1,3}$/.test(text)) return +text >= 1 ? addDays(start, +text - 1) : null;
    const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}|\d{2})?)?$/.exec(text);
    const iso = (year) => `${year}-${pad(+m[2])}-${pad(+m[1])}`;
    if (!m) return validDate(text);
    if (m[3]) return validDate(iso(m[3].length === 2 ? `20${m[3]}` : m[3]));
    const first = validDate(iso(ctx.startDate.slice(0, 4)));
    // A plan over New Year: a date before the plan start means the year the plan ends in
    if (first && first >= start) return first;
    return validDate(iso(ctx.endDate.slice(0, 4))) || first;
}

/** "1-3,5" or "23.5.-25.5." -> [{date, numbered}], or null. */
function parseDays(word, ctx) {
    const days = [];
    for (const part of word.split(',')) {
        const m = DAY_PART.exec(part);
        if (!m) return null;
        const numbered = /^\d+$/.test(m[1]);
        if (m[2] !== undefined && numbered !== /^\d+$/.test(m[2])) return null;
        const first = dayItem(m[1], ctx);
        const last = m[2] === undefined ? first : dayItem(m[2], ctx);
        if (!first || !last || last < first || daysBetween(first, last) > 366) return null;
        for (let d = first; d <= last; d = addDays(d, 1)) days.push({ date: d, numbered });
    }
    return days;
}

/** Tokens of text, offsets relative to the line. */
function lex(text, base) {
    const tokens = [];
    LEX.lastIndex = 0;
    let m;
    while ((m = LEX.exec(text))) {
        const group = m.findIndex((g, i) => i > 0 && g !== undefined);
        const raw = m[group];
        const end = base + m.index + m[0].length;
        tokens.push({ kind: KINDS[group - 1], raw, text: raw.toLowerCase(), start: end - raw.length, end });
    }
    return tokens;
}

function distance(a, b) {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        let prev = row[0];
        row[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const cur = row[j];
            row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
            prev = cur;
        }
    }
    return row[b.length];
}

export const fail = (line, token, code, params = {}) => {
    line.errors.push({ start: token.start, end: token.end, code, params: { n: line.no, word: token.raw, ...params } });
};

/** A word that is no time of day; "10h" gets its own hint. */
export function failTime(line, token) {
    const m = CLOCK_H.exec(token.raw);
    if (m) fail(line, token, 'time_h', { fix: m[1] });
    else fail(line, token, 'time');
}

/** The type of an "@word" token, or null (with an error on the line). */
export function findType(line, token, ctx) {
    line.marks.push({ start: token.start, end: token.end, type: 'type' });
    const word = norm(token.raw);
    const hits = ctx.types.filter((t) => t.names.some((n) => n && norm(n) === word));
    if (word && hits.length === 1) return hits[0].id;
    if (word && hits.length > 1) {
        fail(line, token, 'ambiguous_type');
        return null;
    }
    const close = word && ctx.types.find((t) => t.names.some((n) => n && (norm(n).startsWith(word) || distance(word, norm(n)) <= 2)));
    if (close) fail(line, token, 'suggest_type', { close: typeWord(close.label) });
    else fail(line, token, 'unknown_type');
    return null;
}

function people(line, token, value) {
    const n = +value;
    if (!/^-?\d+$/.test(value) || n < -1) {
        fail(line, token, 'people', { word: value });
        return null;
    }
    return n;
}

/**
 * The times part of a line. Returns {items: [{from, start, duration}], required}: from is the time as
 * written, start the start of this shift, both in minutes after the day's midnight (a series may run past it).
 */
function readTimes(line, tokens) {
    const items = [];
    let required = null;
    let i = 0;
    const is = (k, kind) => tokens[k] && tokens[k].kind === kind;
    const word = (k, ...words) => is(k, 'kw') && words.includes(tokens[k].text);
    const time = (token) => {
        const v = clock(token.text);
        if (v === null) failTime(line, token);
        return v;
    };
    const length = (token) => {
        const v = duration(token.text);
        if (v === null) fail(line, token, 'duration');
        return v;
    };

    const uhr = tokens.filter((t) => UHR.test(t.text));
    if (uhr.length) {
        uhr.forEach((t) => fail(line, t, 'uhr'));
        return { items, required };
    }

    while (i < tokens.length) {
        const t = tokens[i];
        if (t.kind === 'comma') {
            i++;
            continue;
        }
        if (t.kind === 'val' && (is(i + 1, 'dash') || word(i + 1, 'bis', 'to')) && is(i + 2, 'val')) {
            const from = time(t);
            const to = time(tokens[i + 2]);
            i += 3;
            if (from === null || to === null) continue;
            if (from % DAY === to % DAY) fail(line, { ...t, end: tokens[i - 1].end }, 'same');
            else items.push({ from, start: from, duration: (to - from + DAY) % DAY || DAY });
            continue;
        }
        if (t.kind === 'val' && is(i + 1, 'plus') && is(i + 2, 'val')) {
            const from = time(t);
            const len = length(tokens[i + 2]);
            i += 3;
            const isCount = word(i, 'x', '×') && is(i + 1, 'val');
            const isUntil = word(i, 'until', 'bis', 'to') && is(i + 1, 'val');
            if (!isCount && !isUntil) {
                if (from !== null && len !== null) items.push({ from, start: from, duration: len });
                continue;
            }
            const limit = tokens[i + 1];
            i += 2;
            let overlap = 0;
            if (word(i, 'overlap') && is(i + 1, 'val')) {
                const o = length(tokens[i + 1]);
                if (o === null) return { items, required };
                if (len !== null && o >= len) fail(line, tokens[i + 1], 'overlap');
                overlap = o;
                i += 2;
            }
            if (from === null || len === null || overlap >= len) continue;
            const step = len - overlap;
            if (isCount) {
                const n = /^\d+$/.test(limit.text) ? +limit.text : 0;
                if (n < 1 || n > MAX_SERIES) fail(line, limit, 'count', { max: MAX_SERIES });
                else for (let k = 0; k < n; k++) items.push({ from, start: from + k * step, duration: len });
                continue;
            }
            let stop = time(limit);
            if (stop === null) continue;
            while (stop <= from) stop += DAY;
            for (let s = from, k = 0; s < stop && k < MAX_SERIES; s += step, k++) {
                const end = Math.min(s + len, stop);
                if (k > 0 && end - s <= overlap) break; // would only repeat the overlap
                items.push({ from, start: s, duration: end - s });
            }
            continue;
        }
        // A number on its own is the number of people, "-1" comes as dash and number
        if (required === null && items.length && t.kind === 'val' && /^\d+$/.test(t.text)) {
            required = people(line, t, t.text);
            i++;
            continue;
        }
        if (required === null && items.length && t.kind === 'dash' && is(i + 1, 'val')) {
            required = people(line, { ...t, end: tokens[i + 1].end }, `-${tokens[i + 1].text}`);
            i += 2;
            continue;
        }
        if (CLOCK_H.test(t.text)) failTime(line, t);
        else fail(line, t, 'unexpected');
        break;
    }
    return { items, required };
}

/** "[2 @bar]": number of people and shift types for the following lines. */
function readDefault(line, raw, state, ctx) {
    const open = raw.indexOf('[');
    const close = raw.lastIndexOf(']');
    if (close < open + 1 || raw.slice(close + 1).trim()) {
        fail(line, { start: open, end: raw.length, raw: raw.slice(open) }, 'default_line');
        return;
    }
    line.marks.push({ start: open, end: open + 1, type: 'bracket' }, { start: close, end: close + 1, type: 'bracket' });
    const tokens = lex(raw.slice(open + 1, close), open + 1);
    if (!tokens.length) {
        state.types = [];
        state.required = null;
        return;
    }
    const types = [];
    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (t.kind === 'type') types.push(findType(line, t, ctx));
        else if (t.kind === 'val') state.required = people(line, t, t.text);
        else if (t.kind === 'dash' && tokens[i + 1]?.kind === 'val') state.required = people(line, t, `-${tokens[++i].text}`);
        else if (t.kind !== 'comma') fail(line, t, 'default_line');
    }
    if (types.length) state.types = types.filter((id) => id !== null);
}

function readEntry(line, raw, state, ctx) {
    const first = /\S+/.exec(raw);
    const dayToken = { raw: first[0], start: first.index, end: first.index + first[0].length };
    const spaced = SPACED_DAYS.exec(raw);
    if (spaced && /\s/.test(spaced[1])) {
        const fix = spaced[1].replace(/\s+/g, '');
        if (parseDays(fix, ctx)) {
            const start = spaced[0].length - spaced[1].length;
            fail(line, { start, end: spaced[0].length, raw: spaced[1] }, 'days_spaces', { fix });
            return;
        }
    }
    const days = parseDays(first[0], ctx);
    if (!days) {
        fail(line, dayToken, 'days');
        return;
    }
    line.marks.push({ start: dayToken.start, end: dayToken.end, type: 'days' });

    const pipe = raw.indexOf('|', dayToken.end);
    const left = raw.slice(dayToken.end, pipe < 0 ? raw.length : pipe);
    let comment = '';
    if (pipe >= 0) {
        line.marks.push({ start: pipe, end: raw.length, type: 'text' });
        comment = raw.slice(pipe + 1).trim();
        if (comment.length > MAX_COMMENT) fail(line, { start: pipe, end: raw.length, raw: '|' }, 'comment_long', { max: MAX_COMMENT });
    }

    const tokens = lex(left, dayToken.end);
    const explicit = tokens.filter((t) => t.kind === 'type').map((t) => findType(line, t, ctx));
    const rest = tokens.filter((t) => t.kind !== 'type');
    if (!rest.length) {
        fail(line, dayToken, 'no_times');
        return;
    }
    const { items, required } = readTimes(line, rest);
    if (!items.length && !line.errors.length) fail(line, dayToken, 'no_times');

    let types = explicit.length ? explicit : state.types;
    if (!types.length && ctx.typeId) types = [ctx.typeId];
    types = [...new Set(types.filter((id) => id !== null))];
    if (!types.length && !line.errors.length) fail(line, dayToken, 'no_type');

    const count = required ?? state.required ?? ctx.required;
    if (count === null && !line.errors.length) fail(line, dayToken, 'people_missing');

    for (const { date, numbered } of days) {
        for (const item of items) {
            // Day numbers are logical days: before the boundary is the night after the day
            const night = numbered && item.from < ctx.boundary ? DAY : 0;
            const start = addMinutes(date, item.start + night);
            const day = logicalDay(start, ctx.boundary);
            if (serializeDate(day) < ctx.startDate || serializeDate(day) > ctx.endDate) {
                fail(line, dayToken, 'outside');
                return;
            }
            const [iso, time] = toInputValue(start).split('T');
            for (const typeId of types) {
                line.shifts.push({ line: line.no, date: iso, time, day: serializeDate(day), duration: item.duration, typeId, required: count, comment });
            }
        }
    }
}

/** Splits the line into pieces of equal style, for the highlighting layer. */
function segments(raw, marks, errors) {
    const type = new Array(raw.length).fill('');
    const bad = new Array(raw.length).fill(false);
    for (const m of marks) type.fill(m.type, m.start, m.end);
    for (const e of errors) bad.fill(true, e.start, Math.min(e.end, raw.length));
    const out = [];
    for (let i = 0; i < raw.length;) {
        let j = i + 1;
        while (j < raw.length && type[j] === type[i] && bad[j] === bad[i]) j++;
        out.push({ text: raw.slice(i, j), type: type[i], bad: bad[i] });
        i = j;
    }
    return out;
}

/**
 * @param {string} text
 * @param {object} ctx
 * @param {string} ctx.startDate plan start "YYYY-MM-DD"
 * @param {string} ctx.endDate plan end "YYYY-MM-DD"
 * @param {number} ctx.boundary day boundary in minutes after midnight
 * @param {{id: number, label: string, names: string[]}[]} ctx.types
 * @param {number|null} ctx.typeId shift type of lines without "@"
 * @param {number|null} ctx.required number of people of lines without one (-1 unlimited)
 * @returns {{lines: object[], shifts: object[], errors: object[]}} lines holds segments for highlighting,
 *   errors {code, params} with the line number in params.n. A line with an error makes no shifts.
 */
export function parseShiftText(text, ctx) {
    const state = { types: [], required: null };
    const lines = String(text || '').split('\n').map((value, index) => {
        const raw = value.replace(/\r$/, '');
        const line = { no: index + 1, marks: [], errors: [], shifts: [], kind: 'blank' };
        const trimmed = raw.trim();
        if (trimmed.startsWith('#')) {
            line.kind = 'comment';
            line.marks.push({ start: 0, end: raw.length, type: 'comment' });
        } else if (trimmed.startsWith('[')) {
            line.kind = 'default';
            readDefault(line, raw, state, ctx);
        } else if (trimmed) {
            line.kind = 'entry';
            readEntry(line, raw, state, ctx);
        }
        if (line.errors.length) line.shifts = [];
        return { no: line.no, kind: line.kind, errors: line.errors, shifts: line.shifts, segments: segments(raw, line.marks, line.errors) };
    });
    return { lines, shifts: lines.flatMap((l) => l.shifts), errors: lines.flatMap((l) => l.errors) };
}

/**
 * The shift type being typed at the end of `before` (the text up to the caret).
 * @returns {{prefix: string, items: {id: number, label: string, word: string}[]}|null}
 */
export function suggestTypes(before, types) {
    const line = before.slice(before.lastIndexOf('\n') + 1);
    const m = /@([\p{L}\p{N}]*)$/u.exec(line);
    if (!m || line.trimStart().startsWith('#') || line.includes('|')) return null;
    const prefix = norm(m[1]);
    const items = types
        .filter((t) => typeWord(t.label) && t.names.some((n) => n && norm(n).startsWith(prefix)) && !t.names.some((n) => norm(n) === prefix))
        .map((t) => ({ id: t.id, label: t.label, word: typeWord(t.label) }));
    return items.length ? { prefix: m[1], items } : null;
}

/**
 * Examples of the syntax help, using days of the plan. "type" is a shift type as written after "@",
 * "comments" the translated words {setup, series, note} of the examples.
 * @returns {{groups: {key: string, items: {key: string, code: string}[]}[], complete: string}}
 */
export function syntaxExamples({ startDate, endDate, type, comments }) {
    const start = parseDate(startDate);
    const days = daysBetween(start, parseDate(endDate)) + 1;
    const date = (offset) => {
        const [, month, day] = serializeDate(addDays(start, offset)).split('-');
        return `${+day}.${+month}.`;
    };
    const range = days > 1 ? `1-${Math.min(days, 3)}` : '1';
    const group = (key, items) => ({ key, items: Object.entries(items).map(([k, code]) => ({ key: k, code })) });
    return {
        groups: [
            group('days', { days: `${range} 10-14`, dates: days > 1 ? `${date(0)}-${date(1)} 10-14` : `${date(0)} 10-14` }),
            group('times', {
                range: '1 10-14, 22:00-02:00',
                duration: '1 10:30+3:25',
                series: '1 10:00 +4h x3 overlap 15m',
                until: '1 16:00 +2h until 21:00'
            }),
            group('people', { people: '1 10-14 3', unlimited: '1 10-14 -1' }),
            group('type', { type: `1 10-14 @${type}` }),
            group('comment', { comment: `1 10-14 | ${comments.note}` }),
            group('default', { default: `[2 @${type}]\n1 10-14` })
        ],
        complete: [
            `# ${comments.setup}`,
            '1 10-14 4',
            `# ${comments.series}`,
            `${range} 16:00 +3h x3 overlap 15m 2 | ${comments.note}`
        ].join('\n')
    };
}
