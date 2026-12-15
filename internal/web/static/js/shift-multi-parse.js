// Parser for the "paste as text" input of the multi-shift dialog. Pure functions, no DOM, no Alpine.
//
// One shift per line. Separators: spaces, tabs, ";" or ",".
//   [date] time duration participants      e.g. "20.12. 10:00 120 3"
//   [date] start-end participants          e.g. "20.12. 10:00 - 12:00 3"
// - date: YYYY-MM-DD, or D.M. / D.M / D.M.YY / D.M.YYYY (year of the plan if missing). Without a
//   date the line takes the date of the line before (the first line: ctx.date).
// - range: "10:00-12:00", with spaces around the dash, with "–" or "—", or bare hours ("10-12").
//   It may cross midnight ("22:00-02:00").
// - duration: minutes ("120"), "2h", "1h30", "90m" or "1:30".
// - participants: a number >= 1, or -1 for unlimited.
// Empty lines and lines starting with "#" are skipped.

import { parseDate } from './datetime.js';

const pad = (n) => String(n).padStart(2, '0');

// D.M  D.M.  D.M.YY  D.M.YYYY
const DOT_DATE = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}|\d{2})?)?$/;
const DASH = '[-\\u2013\\u2014]'; // hyphen, en dash, em dash
const HOUR_OR_TIME = '\\d{1,2}(?::\\d{2})?';
const RANGE = new RegExp(`^(${HOUR_OR_TIME})${DASH}(${HOUR_OR_TIME})$`);
const TIME_ONLY = new RegExp(`^${HOUR_OR_TIME}$`);
const DASH_ONLY = new RegExp(`^${DASH}$`);
const TIME_DASH = new RegExp(`^${HOUR_OR_TIME}${DASH}$`);
const DASH_TIME = new RegExp(`^${DASH}${HOUR_OR_TIME}$`);

/** "10" or "10:30" -> minutes after midnight, or null. */
function clockOrHour(text) {
    const [h, m = '0'] = text.split(':');
    return clock(h, m);
}

/**
 * Finds a time range at tokens[i]: "10:00-12:00", "10:00 - 12:00", "10:00 -12:00", "10:00- 12:00".
 * Returns {text, used} (the joined range and how many tokens it took) or null.
 */
function rangeAt(tokens, i) {
    const a = tokens[i] || '';
    const b = tokens[i + 1] || '';
    const c = tokens[i + 2] || '';
    if (RANGE.test(a)) return { text: a, used: 1 };
    if (TIME_ONLY.test(a) && DASH_ONLY.test(b) && TIME_ONLY.test(c)) return { text: a + b + c, used: 3 };
    if (TIME_DASH.test(a) && TIME_ONLY.test(b)) return { text: a + b, used: 2 };
    if (TIME_ONLY.test(a) && DASH_TIME.test(b)) return { text: a + b, used: 2 };
    return null;
}

/** ISO date or D.M[.[YY[YY]]] -> "YYYY-MM-DD", or null if it is no valid date. */
function toIsoDate(token, year) {
    let iso = null;
    let m;
    if (/^\d{4}-\d{2}-\d{2}$/.test(token)) {
        iso = token;
    } else if ((m = DOT_DATE.exec(token))) {
        const y = !m[3] ? String(year) : m[3].length === 2 ? `20${m[3]}` : m[3];
        iso = `${y}-${pad(+m[2])}-${pad(+m[1])}`;
    }
    return iso && parseDate(iso) ? iso : null;
}

function isDateToken(token) {
    return /^\d{4}-\d{2}-\d{2}$/.test(token) || DOT_DATE.test(token);
}

/** "H:MM" -> minutes after midnight, or null. */
function clock(h, m) {
    return +h < 24 && +m < 60 ? +h * 60 + +m : null;
}

/** Duration token -> minutes (>= 1), or null. */
function parseDuration(token) {
    let m;
    let minutes = null;
    if ((m = /^(\d+)$/.exec(token))) minutes = +m[1];
    else if ((m = /^(\d+)m$/.exec(token))) minutes = +m[1];
    else if ((m = /^(\d+)h(?:(\d+)m?)?$/.exec(token))) minutes = +m[1] * 60 + (m[2] ? +m[2] : 0);
    else if ((m = /^(\d+):(\d{2})$/.exec(token))) minutes = +m[1] * 60 + +m[2];
    return minutes && minutes >= 1 ? minutes : null;
}

/** Parses one line; `state.date` carries the date from line to line. Returns a row or null. */
function parseLine(tokens, state, year) {
    let i = 0;
    let date = state.date;
    if (isDateToken(tokens[i] || '')) {
        date = toIsoDate(tokens[i], year);
        i++;
    }
    if (!date || i >= tokens.length) return null;

    let start;
    let duration;
    let m;
    const range = rangeAt(tokens, i);
    if (range && (m = RANGE.exec(range.text))) {
        start = clockOrHour(m[1]);
        const end = clockOrHour(m[2]);
        if (start === null || end === null || start === end) return null;
        duration = (end - start + 24 * 60) % (24 * 60);
        i += range.used;
    } else if ((m = /^(\d{1,2}):(\d{2})$/.exec(tokens[i]))) {
        start = clock(m[1], m[2]);
        duration = parseDuration(tokens[i + 1] || '');
        if (start === null || duration === null) return null;
        i += 2;
    } else {
        return null;
    }

    if (!/^-?\d+$/.test(tokens[i] || '') || i !== tokens.length - 1) return null;
    const required = parseInt(tokens[i], 10);
    if (required !== -1 && required < 1) return null;

    state.date = date;
    return { date, time: `${pad(Math.floor(start / 60))}:${pad(start % 60)}`, duration, required };
}

/**
 * @param {string} text pasted lines
 * @param {{date: string, year: number}} ctx date for a first line without a date ("YYYY-MM-DD"), year for "DD.MM."
 * @returns {{rows: {date: string, time: string, duration: number, required: number}[], badLines: number[]}}
 *   badLines holds the 1-based numbers of the lines that could not be read.
 */
export function parseShiftLines(text, ctx) {
    const rows = [];
    const badLines = [];
    const state = { date: ctx && ctx.date ? ctx.date : null };
    String(text || '').split(/\r?\n/).forEach((raw, idx) => {
        const line = raw.trim();
        if (!line || line.startsWith('#')) return;
        const row = parseLine(line.split(/[\s;,]+/).filter(Boolean), state, ctx && ctx.year);
        if (row) rows.push(row);
        else badLines.push(idx + 1);
    });
    return { rows, badLines };
}
