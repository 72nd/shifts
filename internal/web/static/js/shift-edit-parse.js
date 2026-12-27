// Parser and rules for the change field of one shift ("change shifts" mode). Pure functions, no DOM, no Alpine.
// The syntax follows the one of shift-text-parse.js. Parts come in any order, what is missing stays:
//
//   +30m  -1h  +1h30  +0:30  +1d     move the shift
//   10-14  22:00-02:00               new times on the logical day of the shift
//   4h  90m  3h30                    new length
//   Ende +15m  Beginn 9:30  Ende 14  move or set one edge ("Start"/"Anfang"/"End" too)
//   3  0  -1  3p   +1p  -1p          places: absolute (-1 unlimited) or relative
//   @BarSued                         shift type
//   | text   |+ text   |             replace, append to or remove the comment (must come last)

import { parseDate, parseDateTime, serializeDate, serializeDateTime, addDays, addMinutes, minutesOfDay, logicalDay } from './datetime.js';
import { clock, duration, fail, failTime, findType, MAX_COMMENT } from './shift-text-parse.js';
import { isDoubleBooking } from './shift-overlap.js';

// Limits of the server (internal/validation/validator.go)
export const MAX_DURATION = 31 * 1440;
export const MAX_REQUIRED = 10000;
const DAY = 1440;

// A comma only separates when a blank follows: "1,5h" must not silently become "1" and "5h".
const LEX = /(?:\s|,(?=\s|$))*(?:(@[^\s@]*)|(\+)|([-–—])|((?:beginn|start|anfang|ende|end)(?!\p{L}))|((?:bis|to)(?!\p{L}))|(\d[\p{L}\p{N}:.]*)|(,|[^\s,@+\-–—]+))/iuy;
const KINDS = ['type', 'plus', 'dash', 'edge', 'to', 'val', 'junk'];

function lex(text) {
    const tokens = [];
    LEX.lastIndex = 0;
    let m;
    while ((m = LEX.exec(text))) {
        const group = m.findIndex((g, i) => i > 0 && g !== undefined);
        const raw = m[group];
        const end = m.index + m[0].length;
        tokens.push({ kind: KINDS[group - 1], raw, text: raw.toLowerCase(), start: end - raw.length, end });
    }
    return tokens;
}

/** Minutes of a signed move ("30m", "1h30", "0:30", "1d"), or null (with an error). */
function moveLength(line, sign, token) {
    if (/^\d+$/.test(token.text)) {
        fail(line, { ...sign, raw: sign.raw + token.raw }, 'sign_unit', { n: +token.text });
        return null;
    }
    const days = /^(\d+)d$/.exec(token.text);
    const minutes = days ? +days[1] * DAY : duration(token.text);
    if (minutes === null) {
        fail(line, { ...sign, raw: sign.raw + token.raw }, 'duration');
        return null;
    }
    return sign.kind === 'dash' ? -minutes : minutes;
}

/** Reads the part before "|" into change. */
function readParts(line, text, ctx, change) {
    const tokens = lex(text);
    const uhr = tokens.filter((t) => /^(\d{1,2}(:\d{2})?)?uhr$/.test(t.text));
    if (uhr.length) {
        uhr.forEach((t) => fail(line, t, 'uhr'));
        return;
    }

    const times = []; // {kind: 'move'|'range'|'length'|'start'|'end', raw, ...value}
    const source = (from, to) => text.slice(from.start, to.end);
    const setPeople = (value, raw) => {
        const [n, limit] = [value.abs ?? value.rel, MAX_REQUIRED];
        if (change.people) fail(line, { start: 0, end: 0, raw }, 'twice', { what: 'people' });
        else if (Math.abs(n) > limit) fail(line, { start: 0, end: 0, raw }, 'people');
        else change.people = value;
    };
    const isSign = (t) => t?.kind === 'plus' || t?.kind === 'dash';

    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        const next = tokens[i + 1];
        const after = tokens[i + 2];

        if (t.kind === 'type') {
            if (change.typeId !== null) fail(line, t, 'type_many');
            else change.typeId = findType(line, t, ctx);
        } else if (t.kind === 'edge') {
            const edge = ['ende', 'end'].includes(t.text) ? 'end' : 'start';
            if (isSign(next) && after?.kind === 'val') {
                const rel = moveLength(line, next, after);
                if (rel !== null) times.push({ kind: edge, rel, raw: source(t, after) });
                i += 2;
            } else if (next?.kind === 'val') {
                const abs = clock(next.text);
                if (abs === null) failTime(line, next);
                else times.push({ kind: edge, abs, raw: source(t, next) });
                i++;
            } else {
                fail(line, t, 'time');
            }
        } else if (isSign(t)) {
            if (next?.kind !== 'val') {
                fail(line, t, 'junk');
                continue;
            }
            const raw = source(t, next);
            const places = /^(\d+)p$/.exec(next.text);
            if (places) setPeople({ rel: t.kind === 'dash' ? -places[1] : +places[1] }, raw);
            else if (t.kind === 'dash' && next.text === '1') setPeople({ abs: -1 }, raw);
            else {
                const minutes = moveLength(line, t, next);
                if (minutes !== null) times.push({ kind: 'move', minutes, raw });
            }
            i++;
        } else if (t.kind === 'val') {
            // "3 -1h" is a number and a move, not a range: the sign sticks to what follows it
            const signed = next?.kind === 'dash' && after?.kind === 'val' && next.start > t.end && after.start === next.end
                && (after.text === '1' || /\p{L}/u.test(after.text));
            if ((next?.kind === 'dash' || next?.kind === 'to') && after?.kind === 'val' && !signed) {
                const from = clock(t.text);
                const to = clock(after.text);
                if (from === null) failTime(line, t);
                if (to === null) failTime(line, after);
                if (from !== null && to !== null) {
                    const raw = source(t, after);
                    if (from % DAY === to % DAY) fail(line, { ...t, raw }, 'same');
                    else times.push({ kind: 'range', from, length: (to - from + DAY) % DAY || DAY, raw });
                }
                i += 2;
                continue;
            }
            const places = /^(\d+)p?$/.exec(t.text);
            if (places) setPeople({ abs: +places[1] }, t.raw);
            else if (/^\d+:\d+$/.test(t.text)) fail(line, t, 'clock_alone');
            else if (/^\d+\.\d+$/.test(t.text)) fail(line, t, 'time');
            else if (duration(t.text) === null) fail(line, t, /^\d+[hmd]/.test(t.text) ? 'duration' : 'junk');
            else times.push({ kind: 'length', minutes: duration(t.text), raw: t.raw });
        } else {
            fail(line, t, 'junk');
        }
    }

    // Allowed together: a move with relative edges, or edges with each other. Everything at most once.
    const together = (a, b) => {
        const edge = (x) => x.kind === 'start' || x.kind === 'end';
        if (edge(a) && edge(b)) return true;
        const [move, other] = a.kind === 'move' ? [a, b] : [b, a];
        return move.kind === 'move' && edge(other) && other.rel !== undefined;
    };
    times.forEach((item, i) => {
        for (const earlier of times.slice(0, i)) {
            if (earlier.kind === item.kind) {
                fail(line, { start: 0, end: 0, raw: item.raw }, 'twice', { what: 'time' });
                return;
            }
            if (!together(earlier, item)) {
                fail(line, { start: 0, end: 0, raw: item.raw }, 'time_conflict', { a: earlier.raw, b: item.raw });
                return;
            }
        }
    });
    change.times = times;
}

/** Length of a text as the server counts it: code points, stored entities count as one. */
function textLength(text) {
    return [...unescapeText(text)].length;
}

/** The server stores texts HTML-escaped. */
function unescapeText(text) {
    const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#34;': '"', '&#39;': "'" };
    return String(text || '').replace(/&(amp|lt|gt|#34|#39);/g, (e) => entities[e]);
}

/**
 * @param {string} text the change field of one shift
 * @param {{types: {id: number, label: string, names: string[]}[]}} ctx
 * @returns {{change: object|null, errors: {code: string, params: object}[]}} change is null for a blank
 *   text or when there are errors
 */
export function parseShiftChange(text, ctx) {
    const value = String(text || '').trim();
    if (!value) return { change: null, errors: [] };
    const line = { no: 1, marks: [], errors: [] };
    const change = { times: [], people: null, typeId: null, comment: null };

    const pipe = value.indexOf('|');
    if (pipe >= 0) {
        const append = value[pipe + 1] === '+';
        const comment = value.slice(pipe + (append ? 2 : 1)).trim();
        const raw = value.slice(pipe);
        const token = { start: pipe, end: value.length, raw };
        if (comment.includes('|')) fail(line, token, 'twice', { what: 'comment' });
        else if (textLength(comment) > MAX_COMMENT) fail(line, token, 'comment_long', { max: MAX_COMMENT });
        // "|+" without text is one that is still being typed
        else if (comment || !append) change.comment = { append, text: comment };
    }
    readParts(line, pipe >= 0 ? value.slice(0, pipe) : value, ctx, change);

    const errors = line.errors.map(({ code, params: { n, ...params } }) => ({
        code,
        // "n" of fail() is the line number; only sign_unit has a number of its own
        params: code === 'sign_unit' ? { n, ...params } : params,
    }));
    return errors.length ? { change: null, errors } : { change, errors };
}

/** New start and end (floating Dates) of a shift. */
function newTimes(oldStart, oldDuration, times, boundary) {
    const oldEnd = addMinutes(oldStart, oldDuration);
    const day = logicalDay(oldStart, boundary);
    // A clock time before the boundary is the night after the logical day
    const onDay = (minutes) => addMinutes(day, minutes < boundary ? minutes + DAY : minutes);
    const by = (kind) => times.find((t) => t.kind === kind);

    const range = by('range');
    if (range) {
        const start = onDay(range.from);
        return [start, addMinutes(start, range.length)];
    }
    const length = by('length');
    if (length) return [oldStart, addMinutes(oldStart, length.minutes)];

    const move = by('move')?.minutes ?? 0;
    const first = by('start');
    const last = by('end');
    const start = first?.abs !== undefined ? onDay(first.abs) : addMinutes(oldStart, move + (first?.rel ?? 0));
    // An end time is its first occurrence after the start
    const end = last?.abs !== undefined
        ? addMinutes(start, (last.abs - minutesOfDay(start) - 1 + 2 * DAY) % DAY + 1)
        : addMinutes(oldEnd, move + (last?.rel ?? 0));
    return [start, end];
}

/**
 * The state of a shift after a change.
 * @param {object} shift API shift with its active participants
 * @param {object|null} change from parseShiftChange
 * @param {object} ctx {startDate, endDate, boundary, multilingual, expNeeds}
 * @returns {{after: object, fields: object, errors: object[]}} after is the full new state, fields only
 *   what differs (nothing when there are errors)
 */
export function applyShiftChange(shift, change, ctx) {
    const after = {
        type_id: shift.type_id,
        start_time: shift.start_time,
        duration: shift.duration,
        required: shift.required,
        comment_de: shift.comment_de || '',
        comment_en: shift.comment_en || '',
    };
    const before = { ...after };
    const errors = [];
    const error = (code, params = {}) => errors.push({ code, params });
    if (!change) return { after, fields: {}, errors };

    if (change.typeId !== null) after.type_id = change.typeId;

    if (change.times.length) {
        const [start, end] = newTimes(parseDateTime(shift.start_time), shift.duration, change.times, ctx.boundary);
        const length = (end.getTime() - start.getTime()) / 60000;
        after.start_time = serializeDateTime(start);
        after.duration = length;
        if (length <= 0) error('start_after_end');
        else if (length > MAX_DURATION) error('duration', { word: change.times.map((t) => t.raw).join(' ') });
        if (after.start_time !== before.start_time) {
            const day = serializeDate(logicalDay(start, ctx.boundary));
            if (day < ctx.startDate || day > ctx.endDate) error('outside', { day });
        }
    }

    const signed = (shift.participants || []).length;
    if (change.people) {
        const { abs, rel } = change.people;
        if (abs !== undefined) {
            after.required = abs;
        } else if (shift.required >= 1) {
            // Unlimited and placeholder shifts have no number to count from
            after.required = shift.required + rel;
            if (after.required < 1) error('people_low');
            else if (after.required > MAX_REQUIRED) error('people');
        }
        if (after.required !== before.required) {
            if (after.required === 0 && abs === 0 && signed > 0) error('placeholder_signed', { n: signed });
            if (after.required > 0 && ctx.expNeeds > after.required) error('exp_needs', { n: ctx.expNeeds, m: after.required });
        }
    }

    const comment = change.comment;
    if (comment) {
        const set = (key) => {
            const old = after[key];
            if (comment.append && old) after[key] = `${old}\n\n${comment.text}`;
            else if (unescapeText(old) !== comment.text) after[key] = comment.text;
            if (textLength(after[key]) > MAX_COMMENT && !errors.some((e) => e.code === 'comment_long')) {
                error('comment_long', { max: MAX_COMMENT });
            }
        };
        set('comment_en');
        // Removing also clears a German comment left over in a single-language plan
        if (ctx.multilingual || (!comment.append && !comment.text)) set('comment_de');
    }

    const fields = errors.length ? {} : Object.fromEntries(Object.entries(after).filter(([key, v]) => v !== before[key]));
    return { after, fields, errors };
}

/** Start and end of a shift in minutes on a common scale. */
function span(shift) {
    const start = parseDateTime(shift.start_time).getTime() / 60000;
    return [start, start + shift.duration];
}

/**
 * Warnings of the changed shifts, computed on the planned state of all shifts together.
 * @param {{id: number, shifts: object[]}[]} shiftTypes
 * @param {Map<number, object>} afterById after states from applyShiftChange
 * @param {Set<number>} deletedIds shifts marked for deletion
 * @returns {Map<number, {code: string, params: object}[]>} only shifts with warnings
 */
export function shiftEditWarnings(shiftTypes, afterById, deletedIds) {
    const byName = new Map(); // participant name -> the shifts that stay, before and after
    const changed = [];
    for (const shift of shiftTypes.flatMap((t) => t.shifts || [])) {
        if (deletedIds.has(shift.id)) continue;
        const after = afterById.get(shift.id);
        const entry = { shift, after, was: span(shift), is: span(after || shift) };
        if (after) changed.push(entry);
        for (const { name } of shift.participants || []) {
            if (!byName.has(name)) byName.set(name, []);
            byName.get(name).push(entry);
        }
    }

    const result = new Map();
    for (const { shift, after, was, is } of changed) {
        const warnings = [];
        const warn = (code, params = {}) => warnings.push({ code, params });
        const participants = shift.participants || [];
        const signed = participants.length;
        if (after.required > 0 && signed > after.required) warn('overbooked', { n: signed, m: after.required });
        for (const name of new Set(participants.map((p) => p.name))) {
            for (const other of byName.get(name)) {
                if (other.shift.id === shift.id) continue;
                const isSame = after.type_id === (other.after || other.shift).type_id;
                const wasSame = shift.type_id === other.shift.type_id;
                if (isDoubleBooking(...is, ...other.is, isSame) && !isDoubleBooking(...was, ...other.was, wasSame)) {
                    warn('double', { name, otherId: other.shift.id });
                }
            }
        }
        if (after.type_id !== shift.type_id && signed > 0) warn('type_signed', { n: signed });
        if (after.duration > DAY) warn('long');
        if (warnings.length) result.set(shift.id, warnings);
    }
    return result;
}
