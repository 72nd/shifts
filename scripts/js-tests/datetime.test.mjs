// Tests for internal/web/static/js/datetime.js (floating local time helpers).
// Run from the repo root: node --test scripts/js-tests/
// The results must not depend on the process time zone, so run the suite with
// several TZ values (see README.md).

import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDateTime, parseDate, serializeDateTime, serializeDate,
  toInputValue, fromInputValue, addMinutes, addDays, minutesOfDay,
  dateKey, logicalDay, daysBetween, formatTime, formatDate,
  nowInZone, instantInZone, formatDateRange, formatDateRangeShort, durationUntil,
} from '../../internal/web/static/js/datetime.js';

// Helper: a floating Date from an API string, warnings silenced.
const dt = (s) => parseDateTime(s);
const d = (s) => parseDate(s);

// Silence and capture console.warn for one test.
function silentWarn(t) {
  return t.mock.method(console, 'warn', () => {});
}

describe('parseDateTime', () => {
  it('parses a valid value with and without seconds', (t) => {
    silentWarn(t);
    assert.equal(serializeDateTime(dt('2025-03-30T02:30')), '2025-03-30T02:30:00');
    assert.equal(serializeDateTime(dt('2025-03-30T02:30:15')), '2025-03-30T02:30:15');
  });

  it('returns null for impossible dates and warns', (t) => {
    const warn = silentWarn(t);
    assert.equal(parseDateTime('2025-02-30T10:00'), null);
    assert.equal(parseDateTime('2025-13-01T10:00'), null);
    assert.equal(parseDateTime('2025-01-01T24:00'), null);
    assert.equal(warn.mock.callCount(), 3);
  });

  it('rejects offsets, Z and other formats with null', (t) => {
    const warn = silentWarn(t);
    assert.equal(parseDateTime('2025-03-30T02:30:00Z'), null);
    assert.equal(parseDateTime('2025-03-30T02:30:00+01:00'), null);
    assert.equal(parseDateTime('2025-03-30 02:30'), null);
    assert.equal(warn.mock.callCount(), 3);
  });

  it('returns null silently for empty and missing values', (t) => {
    const warn = silentWarn(t);
    assert.equal(parseDateTime(''), null);
    assert.equal(parseDateTime(null), null);
    assert.equal(parseDateTime(undefined), null);
    assert.equal(warn.mock.callCount(), 0);
  });
});

describe('parseDate', () => {
  it('parses a valid day at 00:00', (t) => {
    silentWarn(t);
    assert.equal(serializeDate(d('2024-02-29')), '2024-02-29');
    assert.equal(serializeDateTime(d('2024-02-29')), '2024-02-29T00:00:00');
  });

  it('returns null for impossible days and for date-times', (t) => {
    const warn = silentWarn(t);
    assert.equal(parseDate('2025-02-30'), null);
    assert.equal(parseDate('2025-02-29'), null);
    assert.equal(parseDate('2025-03-30T02:30'), null);
    assert.equal(warn.mock.callCount(), 3);
  });
});

describe('serialize and input values', () => {
  it('serializeDateTime and parseDateTime roundtrip', (t) => {
    silentWarn(t);
    for (const s of ['2025-03-30T02:30:00', '2025-10-26T02:30:59', '2024-12-31T23:59:00']) {
      assert.equal(serializeDateTime(parseDateTime(s)), s);
    }
  });

  it('serializeDate and parseDate roundtrip', (t) => {
    silentWarn(t);
    for (const s of ['2025-03-30', '2025-12-31', '2026-01-01']) {
      assert.equal(serializeDate(parseDate(s)), s);
    }
  });

  it('toInputValue drops seconds and fromInputValue reads it back', (t) => {
    silentWarn(t);
    const v = dt('2025-10-26T02:30:45');
    assert.equal(toInputValue(v), '2025-10-26T02:30');
    assert.equal(serializeDateTime(fromInputValue(toInputValue(v))), '2025-10-26T02:30:00');
  });

  it('fromInputValue returns null for an empty field without a warning', (t) => {
    const warn = silentWarn(t);
    assert.equal(fromInputValue(''), null);
    assert.equal(warn.mock.callCount(), 0);
  });
});

describe('arithmetic', () => {
  it('addMinutes crosses midnight into the next day', () => {
    assert.equal(serializeDateTime(addMinutes(dt('2025-01-01T23:30'), 45)), '2025-01-02T00:15:00');
    assert.equal(serializeDateTime(addMinutes(dt('2025-01-01T00:10'), -15)), '2024-12-31T23:55:00');
  });

  it('addMinutes crosses month and year boundaries', () => {
    assert.equal(serializeDateTime(addMinutes(dt('2025-01-31T23:00'), 120)), '2025-02-01T01:00:00');
    assert.equal(serializeDateTime(addMinutes(dt('2025-12-31T23:00'), 60)), '2026-01-01T00:00:00');
  });

  it('addDays crosses month, leap day and year boundaries', () => {
    assert.equal(serializeDate(addDays(d('2025-02-27'), 2)), '2025-03-01');
    assert.equal(serializeDate(addDays(d('2024-02-28'), 1)), '2024-02-29');
    assert.equal(serializeDate(addDays(d('2025-12-31'), 1)), '2026-01-01');
    assert.equal(serializeDate(addDays(d('2025-01-01'), -1)), '2024-12-31');
  });

  it('keeps the wall clock across the spring DST change (2025-03-30, Europe/Berlin)', () => {
    // 02:00-03:00 does not exist in Berlin on this day. The floating value must not care.
    assert.equal(toInputValue(dt('2025-03-30T02:30')), '2025-03-30T02:30');
    assert.equal(toInputValue(addMinutes(dt('2025-03-30T01:30'), 60)), '2025-03-30T02:30');
    assert.equal(toInputValue(addMinutes(dt('2025-03-30T02:30'), 30)), '2025-03-30T03:00');
    assert.equal(toInputValue(addDays(dt('2025-03-29T02:30'), 1)), '2025-03-30T02:30');
    assert.equal(formatTime(dt('2025-03-30T02:30'), 'de'), '02:30');
  });

  it('keeps the wall clock across the autumn DST change (2025-10-26, Europe/Berlin)', () => {
    // 02:00-03:00 occurs twice in Berlin on this day. The floating value must not care.
    assert.equal(toInputValue(dt('2025-10-26T02:30')), '2025-10-26T02:30');
    assert.equal(toInputValue(addMinutes(dt('2025-10-26T01:30'), 60)), '2025-10-26T02:30');
    assert.equal(toInputValue(addMinutes(dt('2025-10-26T02:30'), 60)), '2025-10-26T03:30');
    assert.equal(toInputValue(addDays(dt('2025-10-25T02:30'), 1)), '2025-10-26T02:30');
    assert.equal(formatTime(dt('2025-10-26T02:30'), 'en'), '02:30');
  });
});

describe('minutesOfDay, dateKey, logicalDay, daysBetween', () => {
  it('minutesOfDay counts from midnight of the wall clock', () => {
    assert.equal(minutesOfDay(dt('2025-03-30T00:00')), 0);
    assert.equal(minutesOfDay(dt('2025-03-30T02:30')), 150);
    assert.equal(minutesOfDay(dt('2025-03-30T23:59')), 1439);
  });

  it('dateKey is the calendar day', (t) => {
    silentWarn(t);
    assert.equal(dateKey(dt('2025-10-26T23:59')), '2025-10-26');
  });

  it('logicalDay applies the boundary (04:00)', () => {
    const boundary = 4 * 60;
    assert.equal(serializeDate(logicalDay(dt('2025-06-14T03:59'), boundary)), '2025-06-13');
    assert.equal(serializeDate(logicalDay(dt('2025-06-14T04:00'), boundary)), '2025-06-14');
    assert.equal(serializeDate(logicalDay(dt('2025-06-14T00:00'), boundary)), '2025-06-13');
    assert.equal(serializeDate(logicalDay(dt('2025-06-14T23:59'), boundary)), '2025-06-14');
  });

  it('logicalDay across a month and year boundary', () => {
    assert.equal(serializeDate(logicalDay(dt('2025-01-01T01:00'), 240)), '2024-12-31');
    assert.equal(serializeDate(logicalDay(dt('2025-03-01T00:30'), 240)), '2025-02-28');
  });

  it('logicalDay returns a Date at 00:00', () => {
    assert.equal(serializeDateTime(logicalDay(dt('2025-06-14T10:00'), 240)), '2025-06-14T00:00:00');
  });

  it('daysBetween counts whole days, also across the DST changes', () => {
    assert.equal(daysBetween(d('2025-03-30'), d('2025-10-26')), 210);
    assert.equal(daysBetween(d('2025-10-26'), d('2025-03-30')), -210);
    assert.equal(daysBetween(d('2024-02-28'), d('2024-03-01')), 2);
    assert.equal(daysBetween(d('2025-05-01'), d('2025-05-01')), 0);
  });
});

describe('formatTime and formatDate', () => {
  it('formatTime gives HH:MM in 24h for de and en', () => {
    assert.equal(formatTime(dt('2025-06-14T09:05'), 'de'), '09:05');
    assert.equal(formatTime(dt('2025-06-14T09:05'), 'en'), '09:05');
    assert.equal(formatTime(dt('2025-06-14T00:00'), 'en'), '00:00');
    assert.equal(formatTime(dt('2025-06-14T23:30')), '23:30');
  });

  it('formatDate uses the locale and the given options', () => {
    const opts = { day: '2-digit', month: '2-digit', year: 'numeric' };
    assert.equal(formatDate(d('2025-03-30'), 'de', opts), '30.03.2025');
    assert.equal(formatDate(d('2025-03-30'), 'en', opts), '30/03/2025');
    assert.equal(formatDate(d('2025-03-30'), 'de', { day: 'numeric', month: 'long' }), '30. März');
    assert.equal(formatDate(d('2025-03-30'), 'en', { day: 'numeric', month: 'long' }), '30 March');
  });

  it('formatDate accepts API strings and returns "" for invalid input', (t) => {
    silentWarn(t);
    const opts = { day: '2-digit', month: '2-digit', year: 'numeric' };
    assert.equal(formatDate('2025-03-30', 'de', opts), '30.03.2025');
    assert.equal(formatDate('2025-03-30T02:30:00', 'de', opts), '30.03.2025');
    assert.equal(formatDate('2025-02-30', 'de', opts), '');
    assert.equal(formatDate(null, 'de', opts), '');
    assert.equal(formatDate(new Date('x'), 'de', opts), '');
  });

  it('formatDate shows the wall clock day for a late shift', () => {
    // 23:30 must stay on the same day in every process time zone.
    const opts = { day: '2-digit', month: '2-digit', year: 'numeric' };
    assert.equal(formatDate(dt('2025-10-26T23:30'), 'en', opts), '26/10/2025');
  });
});

describe('formatDateRange', () => {
  it('writes the weekdays alike and the year once (en-GB adds a comma only before a year)', () => {
    assert.equal(formatDateRange('2026-12-19', '2026-12-20', 'en'), 'Sat 19 December – Sun 20 December 2026');
    assert.equal(formatDateRange('2026-12-19', '2026-12-20', 'de'), 'Sa., 19. Dezember – So., 20. Dezember 2026');
  });

  it('shows both years when the range spans a year change', () => {
    assert.equal(formatDateRange('2025-12-31', '2026-01-01', 'en'), 'Wed 31 December 2025 – Thu 1 January 2026');
  });

  it('shows one day for an empty or equal end and nothing without a start', () => {
    assert.equal(formatDateRange('2026-12-19', '', 'en'), 'Sat 19 December 2026');
    assert.equal(formatDateRange('2026-12-19', '2026-12-19', 'de'), 'Sa., 19. Dezember 2026');
    assert.equal(formatDateRange('', '2026-12-19', 'en'), '');
  });
});

describe('formatDateRangeShort', () => {
  it('abbreviates June and July with a dot in German like the other months', () => {
    assert.equal(formatDateRangeShort('2026-07-03', '2026-07-05', 'de'), '3.–5. Jul. 2026');
    assert.equal(formatDateRangeShort('2026-06-28', '2026-07-02', 'de'), '28. Jun. – 2. Jul. 2026');
    assert.equal(formatDateRangeShort('2026-06-03', '2026-06-03', 'de'), '3. Jun. 2026');
  });

  it('same month: day range with the year once, en dash without spaces', () => {
    assert.equal(formatDateRangeShort('2026-12-26', '2026-12-27', 'de'), '26.–27. Dez. 2026');
    assert.equal(formatDateRangeShort('2026-12-26', '2026-12-27', 'en'), 'Dec 26–27, 2026');
  });

  it('month change in the same year: spaced dash, year once at the end', () => {
    assert.equal(formatDateRangeShort('2026-07-28', '2026-08-02', 'de'), '28. Jul. – 2. Aug. 2026');
    assert.equal(formatDateRangeShort('2026-07-28', '2026-08-02', 'en'), 'Jul 28 – Aug 2, 2026');
  });

  it('year change: both full dates with spaced dash', () => {
    assert.equal(formatDateRangeShort('2026-12-30', '2027-01-02', 'de'), '30. Dez. 2026 – 2. Jan. 2027');
    assert.equal(formatDateRangeShort('2026-12-30', '2027-01-02', 'en'), 'Dec 30, 2026 – Jan 2, 2027');
  });

  it('single day, also for an empty end', () => {
    assert.equal(formatDateRangeShort('2026-12-26', '2026-12-26', 'de'), '26. Dez. 2026');
    assert.equal(formatDateRangeShort('2026-12-26', '2026-12-26', 'en'), 'Dec 26, 2026');
    assert.equal(formatDateRangeShort('2026-12-26', '', 'en'), 'Dec 26, 2026');
  });

  it('nothing without a start', () => {
    assert.equal(formatDateRangeShort('', '2026-12-26', 'en'), '');
  });
});

describe('nowInZone and instantInZone', () => {
  it('nowInZone returns a plausible floating Date', () => {
    const now = nowInZone('Europe/Berlin');
    assert.ok(now instanceof Date);
    assert.equal(now.getUTCMilliseconds(), 0);
    assert.match(serializeDateTime(now), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  });

  it('nowInZone is the real time shifted by the zone offset (less than 14 h)', () => {
    const offsetMs = nowInZone('Pacific/Auckland').getTime() - Date.now();
    assert.ok(Math.abs(offsetMs) < 14 * 3600 * 1000 + 5000, `offset ${offsetMs} ms`);
  });

  it('an unknown zone warns and falls back to UTC', (t) => {
    const warn = silentWarn(t);
    const offsetMs = nowInZone('Not/AZone').getTime() - Date.now();
    assert.ok(Math.abs(offsetMs) < 5000, `offset ${offsetMs} ms`);
    assert.equal(warn.mock.callCount(), 1);
  });

  it('instantInZone converts a real instant to the zone wall clock', () => {
    // Berlin: DST starts 2025-03-30 at 01:00 UTC (02:00 CET becomes 03:00 CEST).
    assert.equal(serializeDateTime(instantInZone('2025-03-30T00:59:00Z', 'Europe/Berlin')), '2025-03-30T01:59:00');
    assert.equal(serializeDateTime(instantInZone('2025-03-30T01:00:00Z', 'Europe/Berlin')), '2025-03-30T03:00:00');
    // Midnight must not come out as 24:00 (hourCycle guard).
    assert.equal(serializeDateTime(instantInZone('2025-06-14T22:00:00Z', 'Europe/Berlin')), '2025-06-15T00:00:00');
    assert.equal(serializeDateTime(instantInZone('2025-12-01T10:00:00Z', 'America/Los_Angeles')), '2025-12-01T02:00:00');
    assert.equal(serializeDateTime(instantInZone('2024-12-01T10:00:00Z', 'Pacific/Auckland')), '2024-12-01T23:00:00');
  });

  it('instantInZone accepts a Date and returns null for invalid input', (t) => {
    silentWarn(t);
    assert.equal(serializeDateTime(instantInZone(new Date('2025-06-14T12:00:00Z'), 'UTC')), '2025-06-14T12:00:00');
    assert.equal(instantInZone('not a date', 'UTC'), null);
  });
});

describe('durationUntil', () => {
  const start = () => dt('2026-12-30T22:00');

  it('takes the next occurrence of the end time', () => {
    assert.equal(durationUntil(start(), '23:30'), 90);
    assert.equal(durationUntil(start(), '02:00'), 240); // over midnight
    assert.equal(durationUntil(start(), '22:00'), 24 * 60); // same time: a full day
  });

  it('keeps the whole days of a longer shift', () => {
    assert.equal(durationUntil(start(), '23:00', 25 * 60), 25 * 60);
    assert.equal(durationUntil(start(), '22:00', 48 * 60), 48 * 60);
    assert.equal(durationUntil(start(), '23:00', 24 * 60), 60);
  });

  it('ignores an unusable previous duration', () => {
    for (const previous of ['', 'abc', -5, 0]) assert.equal(durationUntil(start(), '23:00', previous), 60);
  });

  it('returns null without a start or a complete time', () => {
    assert.equal(durationUntil(null, '23:00'), null);
    for (const time of ['', '23', '24:00', '12:60']) assert.equal(durationUntil(start(), time), null);
  });
});
