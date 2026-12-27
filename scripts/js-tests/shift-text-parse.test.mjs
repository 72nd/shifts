// Tests for internal/web/static/js/shift-text-parse.js (text input of the multi-shift dialog).
// Run from the repo root: node --test scripts/js-tests/

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseShiftText, suggestTypes, syntaxExamples } from '../../internal/web/static/js/shift-text-parse.js';

const types = [
  { id: 1, label: 'Bar', names: ['Bar', 'Bar'] },
  { id: 2, label: 'Einlass', names: ['Einlass', 'Entrance'] },
  { id: 3, label: 'Info Desk', names: ['Info Desk', 'Info Desk'] },
];
const ctx = { startDate: '2026-05-22', endDate: '2026-05-24', boundary: 240, types, typeId: 1, required: 1 };
const parse = (text, c = {}) => parseShiftText(text, { ...ctx, ...c });
const codes = (text, c) => parse(text, c).errors.map((e) => e.code);
const brief = (text, c) => parse(text, c).shifts.map((s) => `${s.date} ${s.time} ${s.duration} ${s.typeId} ${s.required}`);

describe('days', () => {
  it('numbers, ranges and lists count from the plan start', () => {
    assert.deepEqual(parse('1-2 10-11').shifts.map((s) => s.date), ['2026-05-22', '2026-05-23']);
    assert.deepEqual(parse('1,3 10-11').shifts.map((s) => s.date), ['2026-05-22', '2026-05-24']);
  });

  it('dates and date ranges', () => {
    assert.deepEqual(parse('23.5. 10-11').shifts.map((s) => s.date), ['2026-05-23']);
    assert.deepEqual(parse('22.5.-23.5. 10-11').shifts.map((s) => s.date), ['2026-05-22', '2026-05-23']);
    assert.deepEqual(parse('2026-05-24 10-11').shifts.map((s) => s.date), ['2026-05-24']);
  });

  it('takes the year of a plan over New Year from the plan period', () => {
    const c = { startDate: '2026-12-30', endDate: '2027-01-02' };
    assert.deepEqual(parse('31.12.,1.1. 10-11', c).shifts.map((s) => s.date), ['2026-12-31', '2027-01-01']);
  });

  it('a day number before the boundary is the night after that day, a date is the calendar date', () => {
    assert.equal(parse('1 02:00-03:00').shifts[0].date, '2026-05-23');
    assert.equal(parse('1 02:00-03:00').shifts[0].day, '2026-05-22');
    assert.equal(parse('23.5. 02:00-03:00').shifts[0].date, '2026-05-23');
  });

  it('keeps a series that starts before the boundary in one night', () => {
    assert.deepEqual(parse('1 02:00 +1h x3').shifts.map((s) => `${s.date} ${s.time}`), ['2026-05-23 02:00', '2026-05-23 03:00', '2026-05-23 04:00']);
  });

  it('rejects days outside the plan and unreadable days', () => {
    assert.deepEqual(codes('4 10-11'), ['outside']);
    assert.deepEqual(codes('1.6. 10-11'), ['outside']);
    assert.deepEqual(codes('0 10-11'), ['days']);
    assert.deepEqual(codes('3-1 10-11'), ['days']);
    assert.deepEqual(codes('31.2. 10-11'), ['days']);
    assert.deepEqual(codes('Bar 10-11'), ['days']);
  });
});

describe('times', () => {
  it('ranges, also across midnight and with spaces around the dash', () => {
    assert.deepEqual(brief('1 10-14, 22:00 - 02:00, 9 bis 10:30'), [
      '2026-05-22 10:00 240 1 1', '2026-05-22 22:00 240 1 1', '2026-05-22 09:00 90 1 1',
    ]);
  });

  it('start plus duration', () => {
    assert.deepEqual(parse('1 10:30+3:25, 14+4h, 9+1h30, 8+90m').shifts.map((s) => s.duration), [205, 240, 90, 90]);
  });

  it('series by count with overlap, past midnight', () => {
    assert.deepEqual(brief('1 18:00 +4h x3 overlap 15m'), [
      '2026-05-22 18:00 240 1 1', '2026-05-22 21:45 240 1 1', '2026-05-23 01:30 240 1 1',
    ]);
  });

  it('series up to an end, the last shift shortened', () => {
    assert.deepEqual(parse('1 18:00 +2h until 23:00').shifts.map((s) => [s.time, s.duration]), [['18:00', 120], ['20:00', 120], ['22:00', 60]]);
  });

  it('reports what is wrong', () => {
    assert.deepEqual(codes('1 25:00-26:00'), ['time', 'time']);
    assert.deepEqual(codes('1 10.30-12'), ['time']);
    assert.deepEqual(codes('1 10-10'), ['same']);
    assert.deepEqual(codes('1 10+120'), ['duration']);
    assert.deepEqual(codes('1 10 +4h x0'), ['count']);
    assert.deepEqual(codes('1 10 +1h x3 overlap 1h'), ['overlap']);
    assert.deepEqual(codes('1 10-12 foo'), ['unexpected']);
    assert.deepEqual(codes('1 10:00 120 3'), ['unexpected']);
    assert.deepEqual(codes('1'), ['no_times']);
  });
});

describe('people and types', () => {
  it('a number after the times is the number of people', () => {
    assert.deepEqual(parse('1 10-11, 11-12 3').shifts.map((s) => s.required), [3, 3]);
    assert.equal(parse('1 10-11 -1').shifts[0].required, -1);
    assert.equal(parse('1 10-11 0').shifts[0].required, 0); // placeholder
    assert.deepEqual(codes('1 10-11 -2'), ['people']);
    assert.deepEqual(codes('1 10-11', { required: null }), ['people_missing']);
  });

  it('@type by any language, case and spaces not counting, one shift per type', () => {
    assert.deepEqual(parse('1 10-11 @entrance @infodesk').shifts.map((s) => s.typeId), [2, 3]);
    assert.deepEqual(parse('1 10-11 3 @einlass').shifts.map((s) => [s.typeId, s.required]), [[2, 3]]);
  });

  it('suggests a close type and rejects unknown or missing ones', () => {
    const { errors } = parse('1 10-11 @einlas');
    assert.equal(errors[0].code, 'suggest_type');
    assert.equal(errors[0].params.close, 'Einlass');
    assert.deepEqual(codes('1 10-11 @zzzzzz'), ['unknown_type']);
    assert.deepEqual(codes('1 10-11', { typeId: null }), ['no_type']);
  });

  it('default line sets people and types until "[]"', () => {
    assert.deepEqual(brief('[2 @einlass]\n1 10-11\n1 11-12 5 @bar\n[]\n1 12-13'), [
      '2026-05-22 10:00 60 2 2', '2026-05-22 11:00 60 1 5', '2026-05-22 12:00 60 1 1',
    ]);
  });
});

describe('lines', () => {
  it('takes the rest after | as comment', () => {
    assert.equal(parse('1 10-11 | Back door, @ 5 | ask').shifts[0].comment, 'Back door, @ 5 | ask');
  });

  it('skips empty and comment lines; a bad line makes no shifts, the others stay', () => {
    const r = parse('# note\n\n1 10-11\n1 foo');
    assert.equal(r.shifts.length, 1);
    assert.equal(r.errors[0].params.n, 4);
  });

  it('segments cover each line exactly', () => {
    const text = ' 1-2  10-14, 14+4h 3 @bar | x\n[@bar]\n1 oops';
    const lines = parse(text).lines.map((l) => l.segments.map((s) => s.text).join(''));
    assert.deepEqual(lines, text.split('\n'));
  });

  it('handles empty input', () => {
    assert.deepEqual(parse('').shifts, []);
    assert.deepEqual(parse('').errors, []);
  });
});

describe('suggestTypes', () => {
  it('offers the types that start with what is typed after @', () => {
    assert.deepEqual(suggestTypes('1 10-11 @in', types).items.map((i) => i.word), ['InfoDesk']);
    assert.equal(suggestTypes('1 10-11 @', types).items.length, 3);
    assert.equal(suggestTypes('1 10-11 @bar', types), null);
    assert.equal(suggestTypes('1 10-11 | mail@', types), null);
  });
});

describe('hints for likely typos', () => {
  const hint = (text, c) => parse(text, c).errors.map((e) => [e.code, e.params.fix]);

  it('spaces inside the days', () => {
    assert.deepEqual(hint('1, 3 10-14'), [['days_spaces', '1,3']]);
    assert.deepEqual(hint('1 - 3 10-14 2'), [['days_spaces', '1-3']]);
    assert.deepEqual(hint('22.5. - 23.5. 10-14'), [['days_spaces', '22.5.-23.5.']]);
    assert.deepEqual(codes('1 10 - 14, 16 - 18'), []);
  });

  it('"Uhr" after a time', () => {
    assert.deepEqual(codes('1 10-14 Uhr'), ['uhr']);
    assert.deepEqual(codes('1 10-14Uhr'), ['uhr']);
    assert.deepEqual(codes('1 10Uhr-14Uhr'), ['uhr', 'uhr']);
  });

  it('"h" on a time of day', () => {
    assert.deepEqual(hint('1 10h-14h'), [['time_h', '10'], ['time_h', '14']]);
    assert.deepEqual(hint('1 10:30h'), [['time_h', '10:30']]);
  });
});

describe('syntaxExamples', () => {
  const comments = { setup: 'Setup', series: 'Evening', note: 'Back door' };
  for (const [name, endDate] of [['one day', '2026-05-22'], ['three days', '2026-05-24']]) {
    it(`all parse without errors (plan of ${name})`, () => {
      const { groups, complete } = syntaxExamples({ startDate: '2026-05-22', endDate, type: 'Einlass', comments });
      const codesList = [...groups.flatMap((g) => g.items.map((i) => i.code)), complete];
      for (const code of codesList) {
        const r = parse(code, { endDate });
        assert.deepEqual(r.errors, [], code);
        assert.ok(r.shifts.length, code);
      }
    });
  }
});
