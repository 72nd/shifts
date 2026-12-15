// Tests for internal/web/static/js/shift-multi-parse.js (paste-as-text input of the multi-shift dialog).
// Run from the repo root: node --test scripts/js-tests/

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseShiftLines } from '../../internal/web/static/js/shift-multi-parse.js';

const ctx = { date: '2026-12-20', year: 2026 };
const parse = (text, c = ctx) => parseShiftLines(text, c);

describe('parseShiftLines', () => {
  it('reads date, time, duration and participants', () => {
    const { rows, badLines } = parse('2026-12-21 10:00 120 3');
    assert.deepEqual(rows, [{ date: '2026-12-21', time: '10:00', duration: 120, required: 3 }]);
    assert.deepEqual(badLines, []);
  });

  it('accepts German dates with and without year', () => {
    const { rows } = parse('20.12. 9:30 60 2\n21.12.2027 10:00 60 1');
    assert.equal(rows[0].date, '2026-12-20');
    assert.equal(rows[0].time, '09:30');
    assert.equal(rows[1].date, '2027-12-21');
  });

  it('takes a missing date from the line before, the first line from the context', () => {
    const { rows } = parse('10:00 60 2\n21.12. 8:00 60 1\n12:00 60 3');
    assert.deepEqual(rows.map((r) => r.date), ['2026-12-20', '2026-12-21', '2026-12-21']);
  });

  it('accepts all duration spellings', () => {
    const { rows } = parse('10:00 90 1\n10:00 90m 1\n10:00 2h 1\n10:00 1h30 1\n10:00 1h30m 1\n10:00 1:30 1');
    assert.deepEqual(rows.map((r) => r.duration), [90, 90, 120, 90, 90, 90]);
  });

  it('accepts short dates like 23.5. and 23.5, and two-digit years', () => {
    const { rows, badLines } = parse('23.5. 10:00 60 1\n3.5 10:00 60 1\n23.5.27 10:00 60 1\n23.5.2027 10:00 60 1');
    assert.deepEqual(rows.map((r) => r.date), ['2026-05-23', '2026-05-03', '2027-05-23', '2027-05-23']);
    assert.deepEqual(badLines, []);
  });

  it('accepts a range with spaces around the dash and with en or em dashes', () => {
    const { rows, badLines } = parse('10:00 - 12:00 3\n10:00 \u2013 12:00 3\n10:00\u201412:00 3\n10:00 -12:00 3\n10:00- 12:00 3');
    assert.deepEqual(rows.map((r) => [r.time, r.duration, r.required]), Array(5).fill(['10:00', 120, 3]));
    assert.deepEqual(badLines, []);
  });

  it('accepts bare hours in a range', () => {
    const { rows } = parse('10-12 2\n9 - 17 4\n9:30-11 1');
    assert.deepEqual(rows.map((r) => [r.time, r.duration]), [['10:00', 120], ['09:00', 480], ['09:30', 90]]);
  });

  it('does not take a duration and -1 participants for a range', () => {
    const { rows, badLines } = parse('10:00 60 -1\n10:00 1:30 -1');
    assert.deepEqual(rows.map((r) => [r.duration, r.required]), [[60, -1], [90, -1]]);
    assert.deepEqual(badLines, []);
  });

  it('reads a time range, also across midnight', () => {
    const { rows } = parse('10:00-12:30 3\n22:00-02:00 1');
    assert.deepEqual(rows.map((r) => [r.time, r.duration]), [['10:00', 150], ['22:00', 240]]);
  });

  it('accepts tabs, semicolons and commas as separators', () => {
    const { rows, badLines } = parse('20.12.\t10:00\t120\t3\n21.12.;10:00;60;2\n22.12., 10:00, 60, 1');
    assert.equal(rows.length, 3);
    assert.deepEqual(badLines, []);
  });

  it('allows -1 (unlimited) but not 0 or less', () => {
    const { rows, badLines } = parse('10:00 60 -1\n10:00 60 0\n10:00 60 -2');
    assert.deepEqual(rows.map((r) => r.required), [-1]);
    assert.deepEqual(badLines, [2, 3]);
  });

  it('reports unreadable lines with their number and keeps the good ones', () => {
    const { rows, badLines } = parse('# comment\n\n10:00 60 2\nfoo\n25:00 60 2\n10:00 0 2\n31.02. 10:00 60 2\n10:00 60 2 extra\n10:00 60');
    assert.equal(rows.length, 1);
    assert.deepEqual(badLines, [4, 5, 6, 7, 8, 9]);
  });

  it('needs a date from somewhere', () => {
    const { rows, badLines } = parse('10:00 60 2', { date: null, year: 2026 });
    assert.equal(rows.length, 0);
    assert.deepEqual(badLines, [1]);
  });

  it('rejects a range with equal start and end', () => {
    assert.deepEqual(parse('10:00-10:00 2').badLines, [1]);
  });

  it('handles empty input', () => {
    assert.deepEqual(parse(''), { rows: [], badLines: [] });
  });
});
