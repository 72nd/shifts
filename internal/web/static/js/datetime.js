/**
 * Floating local time helpers.
 *
 * Shift times and plan dates are "floating" wall-clock values without offset
 * (API format "YYYY-MM-DDTHH:MM:SS" and "YYYY-MM-DD"). They are held as Date
 * objects whose UTC fields contain the wall clock, e.g. "2025-03-30T01:30:00"
 * is Date.UTC(2025, 2, 30, 1, 30). Formatting always uses
 * Intl.DateTimeFormat with timeZone 'UTC'. The result is therefore identical in
 * every browser time zone and there are no daylight saving gaps.
 *
 * Outside this module no code may use: new Date(apiString), the local
 * getters/setters (getHours, getDate, setHours, ...), toISOString,
 * getTimezoneOffset, or toLocale*String without an explicit timeZone.
 */

const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_MINUTE = 60 * 1000;
const MS_DAY = 24 * 60 * MS_MINUTE;

const pad = (n, len = 2) => String(n).padStart(len, '0');

/** Maps short language codes to the fixed 24h locales used by the app. */
function resolveLocale(locale) {
  if (!locale || locale === 'de') return 'de-DE';
  if (locale === 'en') return 'en-GB';
  return locale;
}

/** Builds a floating Date from parts; null if a part overflowed (e.g. Feb 30). */
function build(y, mo, d, h, mi, s) {
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  if (
    date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d ||
    date.getUTCHours() !== h || date.getUTCMinutes() !== mi || date.getUTCSeconds() !== s
  ) {
    return null;
  }
  return date;
}

/**
 * Parses "YYYY-MM-DDTHH:MM[:SS]" into a floating Date.
 * Anything else (offsets, "Z", other formats) yields null and a console warning; an empty value yields null silently.
 * @param {string} str
 * @returns {Date|null}
 */
export function parseDateTime(str) {
  const m = typeof str === 'string' ? DATETIME_RE.exec(str) : null;
  const date = m ? build(+m[1], +m[2], +m[3], +m[4], +m[5], m[6] ? +m[6] : 0) : null;
  // An empty value is an absent field (e.g. a form that is not filled yet), not a malformed one
  if (!date && str !== '' && str != null) console.warn('datetime: invalid date-time value', str);
  return date;
}

/**
 * Parses "YYYY-MM-DD" into a Date at 00:00 (UTC fields).
 * @param {string} str
 * @returns {Date|null}
 */
export function parseDate(str) {
  const m = typeof str === 'string' ? DATE_RE.exec(str) : null;
  const date = m ? build(+m[1], +m[2], +m[3], 0, 0, 0) : null;
  if (!date) console.warn('datetime: invalid date value', str);
  return date;
}

/**
 * Serializes to the API format "YYYY-MM-DDTHH:MM:SS".
 * @param {Date} d
 * @returns {string}
 */
export function serializeDateTime(d) {
  return `${serializeDate(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/**
 * Serializes to "YYYY-MM-DD".
 * @param {Date} d
 * @returns {string}
 */
export function serializeDate(d) {
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * Value for <input type="datetime-local">: "YYYY-MM-DDTHH:MM".
 * @param {Date} d
 * @returns {string}
 */
export function toInputValue(d) {
  return `${serializeDate(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/**
 * Reads a <input type="datetime-local"> value; same as parseDateTime.
 * @param {string} str
 * @returns {Date|null}
 */
export function fromInputValue(str) {
  return parseDateTime(str);
}

/**
 * Returns a new Date moved by the given minutes (pure wall-clock arithmetic).
 * @param {Date} d
 * @param {number} minutes
 * @returns {Date}
 */
export function addMinutes(d, minutes) {
  return new Date(d.getTime() + minutes * MS_MINUTE);
}

/**
 * Returns a new Date moved by the given days (pure wall-clock arithmetic).
 * @param {Date} d
 * @param {number} days
 * @returns {Date}
 */
export function addDays(d, days) {
  return new Date(d.getTime() + days * MS_DAY);
}

/**
 * Minutes since midnight of the wall clock.
 * @param {Date} d
 * @returns {number}
 */
export function minutesOfDay(d) {
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/**
 * Calendar day key "YYYY-MM-DD" (same as serializeDate).
 * @param {Date} d
 * @returns {string}
 */
export function dateKey(d) {
  return serializeDate(d);
}

/**
 * The logical day (Date at 00:00) a time belongs to: times before the daily
 * boundary (minutes after midnight) count towards the previous day.
 * @param {Date} d
 * @param {number} boundaryMinutes
 * @returns {Date}
 */
export function logicalDay(d, boundaryMinutes) {
  const midnight = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  return minutesOfDay(d) < boundaryMinutes ? addDays(midnight, -1) : midnight;
}

/**
 * Whole days from a to b (b - a). Both should be at 00:00; rounds defensively.
 * @param {Date} a
 * @param {Date} b
 * @returns {number}
 */
export function daysBetween(a, b) {
  return Math.round((b.getTime() - a.getTime()) / MS_DAY);
}

/**
 * Minutes from start to an end given as wall-clock time "HH:MM": its next occurrence after start
 * (the same time means a full day). A time cannot express whole days, so those of the previous
 * duration are kept.
 * @param {Date|null} start
 * @param {string} time "HH:MM"
 * @param {number|string} [previous] duration in minutes before the change
 * @returns {number|null} null without a start or a valid time
 */
export function durationUntil(start, time, previous) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || '');
  if (!start || !m) return null;
  const day = 24 * 60;
  const next = (+m[1] * 60 + +m[2] - minutesOfDay(start) - 1 + day) % day + 1;
  const wholeDays = previous > day ? Math.floor((previous - 1) / day) : 0;
  return wholeDays * day + next;
}

/**
 * "HH:MM" in 24h notation. Locale: 'de' (de-DE, default), 'en' (en-GB) or a BCP 47 tag.
 * @param {Date} d
 * @param {string} [locale]
 * @returns {string}
 */
export function formatTime(d, locale) {
  return new Intl.DateTimeFormat(resolveLocale(locale), {
    timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(d);
}

/**
 * Formats the date part with Intl ({ timeZone: 'UTC', ...options }).
 * Accepts a floating Date, or an API string ("YYYY-MM-DD" or "YYYY-MM-DDTHH:MM[:SS]"),
 * which is parsed first. Invalid input returns ''.
 * @param {Date|string} d
 * @param {string} [locale]
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
export function formatDate(d, locale, options) {
  if (typeof d === 'string') {
    d = d.includes('T') ? parseDateTime(d) : parseDate(d);
  }
  if (!(d instanceof Date) || isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(resolveLocale(locale), { ...options, timeZone: 'UTC' }).format(d);
}

/**
 * A date range with short weekdays, the year after each end that needs it and an en dash:
 * "Sa., 19. Dezember – So., 20. Dezember 2026". The year is appended to the day instead of being
 * an Intl option, because en-GB writes "Sat 19 December" but "Sun, 20 December 2026" (comma only with a year).
 * @param {string} start "YYYY-MM-DD"
 * @param {string} [end] "YYYY-MM-DD"; empty or equal to start gives one day
 * @param {string} [locale]
 * @returns {string} '' without a valid start
 */
export function formatDateRange(start, end, locale) {
  const day = (s, withYear) => {
    const text = formatDate(s, locale, { weekday: 'short', month: 'long', day: 'numeric' });
    return withYear && text ? `${text} ${formatDate(s, locale, { year: 'numeric' })}` : text;
  };
  if (!start) return '';
  if (!end || end === start) return day(start, true);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${day(start, !sameYear)} – ${day(end, true)}`;
}

/**
 * A date range without weekdays, with abbreviated months (Intl's de and en short forms) and the year once:
 * "26.–27. Dez. 2026", "28. Jul. – 2. Aug. 2026", "30. Dez. 2026 – 2. Jan. 2027", "26. Dez. 2026".
 * English uses US order: "Dec 26–27, 2026", "Jul 28 – Aug 2, 2026", "Dec 26, 2026".
 * @param {string} start "YYYY-MM-DD"
 * @param {string} [end] "YYYY-MM-DD"; empty or equal to start gives one day
 * @param {string} [locale] 'de' or 'en'
 * @returns {string} '' without a valid start
 */
export function formatDateRangeShort(start, end, locale) {
  if (!start) return '';
  const isEn = locale === 'en';
  const loc = isEn ? 'en-US' : resolveLocale(locale);
  // CLDR writes June and July in full in German; abbreviate them with a dot like the other months
  const part = (s, options) => formatDate(s, loc, options).replace(/\bJuni\b/, 'Jun.').replace(/\bJuli\b/, 'Jul.');
  const full = (s) => part(s, { day: 'numeric', month: 'short', year: 'numeric' });
  if (!end || end === start) return full(start);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    // Same month: the month and year appear once
    return isEn
      ? `${part(start, { month: 'short', day: 'numeric' })}–${part(end, { day: 'numeric' })}, ${part(end, { year: 'numeric' })}`
      : `${part(start, { day: 'numeric' })}.–${full(end)}`;
  }
  const left = start.slice(0, 4) === end.slice(0, 4)
    ? part(start, { day: 'numeric', month: 'short' })
    : full(start);
  return `${left} – ${full(end)}`;
}

/**
 * Current wall clock in an IANA time zone as a floating Date (seconds precision).
 * An unknown zone logs a warning and falls back to UTC.
 * @param {string} timeZone e.g. plan.time_zone
 * @returns {Date}
 */
export function nowInZone(timeZone) {
  return instantInZone(new Date(), timeZone);
}

/**
 * Converts a real instant (RFC3339 string such as created_at, or a Date) to the
 * wall clock in an IANA time zone, as a floating Date. Invalid input yields null.
 * @param {string|Date} instant
 * @param {string} timeZone
 * @returns {Date|null}
 */
export function instantInZone(instant, timeZone) {
  const real = instant instanceof Date ? instant : new Date(instant);
  if (isNaN(real.getTime())) return null;
  let fmt;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  } catch (e) {
    console.warn('datetime: unknown time zone', timeZone);
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  }
  const p = {};
  for (const part of fmt.formatToParts(real)) p[part.type] = part.value;
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second));
}
