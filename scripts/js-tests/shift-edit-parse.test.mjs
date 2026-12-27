// Tests for internal/web/static/js/shift-edit-parse.js (change field of the "change shifts" mode).
// Run from the repo root: node --test scripts/js-tests/

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseShiftChange, applyShiftChange, shiftEditWarnings } from '../../internal/web/static/js/shift-edit-parse.js';

const types = [
  { id: 1, label: 'Bar', names: ['Bar', 'Bar'] },
  { id: 2, label: 'Einlass', names: ['Einlass', 'Entrance'] },
  { id: 3, label: 'Bar Süd', names: ['Bar Süd', 'Bar South'] },
];
const ctx = { types, startDate: '2026-05-22', endDate: '2026-05-24', boundary: 240, multilingual: false, expNeeds: 0 };
const shift = (over = {}) => ({
  id: 1, type_id: 1, start_time: '2026-05-23T10:00:00', duration: 240, required: 3,
  comment_de: '', comment_en: '', participants: [], ...over,
});
const people = (...names) => names.map((name, i) => ({ id: i + 1, name }));

function apply(text, over = {}, c = {}) {
  const { change, errors } = parseShiftChange(text, ctx);
  assert.deepEqual(errors, [], text);
  return applyShiftChange(shift(over), change, { ...ctx, ...c });
}
const codes = (text) => parseShiftChange(text, ctx).errors.map((e) => e.code);
const applyCodes = (...args) => apply(...args).errors.map((e) => e.code);
/** "DD HH:MM minutes" of the new state */
const times = (text, over, c) => {
  const { after, errors } = apply(text, over, c);
  assert.deepEqual(errors, [], text);
  return `${after.start_time.slice(8, 10)} ${after.start_time.slice(11, 16)} ${after.duration}`;
};

describe('parse', () => {
  it('blank text is no change and no error', () => {
    assert.deepEqual(parseShiftChange('  ', ctx), { change: null, errors: [] });
  });

  it('errors with their codes and the offending word', () => {
    const cases = {
      '@Foo': 'unknown_type', '@Einlas': 'suggest_type', '25-26': 'time,time', '10.30': 'time', '10h-14h': 'time_h,time_h',
      'Ende 14h': 'time_h', Ende: 'time', '10-14 Uhr': 'uhr', '10Uhr': 'uhr', '+0m': 'duration', '2d': 'duration',
      '10-10': 'same', '+1': 'sign_unit', '-2': 'sign_unit', 'Ende +1': 'sign_unit', '10:00': 'clock_alone',
      '+30m 10-14': 'time_conflict', '4h 10-14': 'time_conflict', '+30m Ende 14': 'time_conflict',
      'Ende +15m 4h': 'time_conflict', '+30m +1h': 'twice', '3 4': 'twice', '3 -1': 'twice', 'Ende 14 Ende 15': 'twice',
      '| a | b': 'twice', '@Bar @Einlass': 'type_many', hallo: 'junk', '1,5h': 'junk', '+': 'junk',
      20000: 'people', [`| ${'x'.repeat(2001)}`]: 'comment_long',
    };
    for (const [text, expected] of Object.entries(cases)) {
      assert.equal(codes(text).join(), expected, text);
      assert.equal(parseShiftChange(text, ctx).change, null);
      for (const e of parseShiftChange(text, ctx).errors) assert.ok(e.params.word, text);
    }
  });

  it('params of the errors', () => {
    const params = (text) => parseShiftChange(text, ctx).errors[0].params;
    assert.deepEqual(params('+1'), { word: '+1', n: 1 });
    assert.equal(params('@Einlas').close, 'Einlass');
    assert.equal(params('10h-11').fix, '10');
    assert.equal(params('3 4').what, 'people');
    assert.deepEqual(params('+30m 10-14'), { word: '10-14', a: '+30m', b: '10-14' });
  });
});

describe('times', () => {
  it('moves the shift', () => {
    assert.equal(times('+30m'), '23 10:30 240');
    assert.equal(times('-1h'), '23 09:00 240');
    assert.equal(times('+1h30'), '23 11:30 240');
    assert.equal(times('+0:30'), '23 10:30 240');
    assert.equal(times('–15m'), '23 09:45 240');
    assert.equal(times('+1d'), '24 10:00 240');
  });

  it('sets range and length', () => {
    assert.equal(times('12-15'), '23 12:00 180');
    assert.equal(times('12:30 bis 15'), '23 12:30 150');
    assert.equal(times('22-02'), '23 22:00 240');
    assert.equal(times('90m'), '23 10:00 90');
    assert.equal(times('3h30'), '23 10:00 210');
  });

  it('moves and sets edges', () => {
    assert.equal(times('Ende +15m'), '23 10:00 255');
    assert.equal(times('start -30m'), '23 09:30 270');
    assert.equal(times('Beginn 9:30'), '23 09:30 270');
    assert.equal(times('End 15'), '23 10:00 300');
    assert.equal(times('+30m Ende +15m'), '23 10:30 255');
    assert.equal(times('Beginn 11 Ende 12'), '23 11:00 60');
    assert.equal(times('Ende 9'), '23 10:00 1380');
  });

  it('rejects a start after the end', () => {
    assert.deepEqual(applyCodes('Beginn 15'), ['start_after_end']);
    assert.deepEqual(applyCodes('Ende -4h'), ['start_after_end']);
    assert.deepEqual(apply('Beginn 15').fields, {});
  });

  it('keeps clock times on the logical day of the shift', () => {
    const night = { start_time: '2026-05-24T01:00:00', duration: 60 }; // logical day 23
    assert.equal(times('02-06', night), '24 02:00 240');
    assert.equal(times('22-23', night), '23 22:00 60');
    assert.equal(times('Beginn 0:30', night), '24 00:30 90');
    assert.equal(times('02-06', night, { boundary: 0 }), '24 02:00 240');
    assert.equal(times('02-06', {}, { boundary: 0 }), '23 02:00 240');
    assert.equal(times('02-06'), '24 02:00 240');
    assert.equal(times('+30m', { start_time: '2026-05-23T23:45:00' }), '24 00:15 240');
  });

  it('rejects days outside the plan by their logical day', () => {
    const late = { start_time: '2026-05-24T23:45:00' };
    assert.equal(times('+30m', late), '25 00:15 240');
    assert.deepEqual(apply('+1d', late).errors, [{ code: 'outside', params: { day: '2026-05-25' } }]);
    assert.deepEqual(applyCodes('+1d', { start_time: '2026-05-24T10:00:00' }), ['outside']);
    // A shift that is already outside can still get other changes
    assert.deepEqual(applyCodes('2', { start_time: '2026-06-01T10:00:00' }), []);
  });

  it('rejects more than 31 days', () => {
    assert.deepEqual(applyCodes('Ende +40d'), ['duration']);
  });
});

describe('people', () => {
  const required = (text, over) => apply(text, over).after.required;

  it('absolute and relative', () => {
    assert.equal(required('5'), 5);
    assert.equal(required('5p'), 5);
    assert.equal(required('-1'), -1);
    assert.equal(required('0'), 0);
    assert.equal(required('+1p'), 4);
    assert.equal(required('-1p'), 2);
  });

  it('relative changes leave unlimited and placeholder shifts alone', () => {
    for (const n of [-1, 0]) assert.deepEqual(apply('+1p', { required: n }).fields, {});
  });

  it('is told apart from a move', () => {
    assert.deepEqual(apply('3 -1h').fields, { start_time: '2026-05-23T09:00:00' });
    assert.deepEqual(apply('10-14 -1').fields, { required: -1 });
  });

  it('limits', () => {
    assert.deepEqual(applyCodes('-3p'), ['people_low']);
    assert.deepEqual(apply('0', { participants: people('Anna', 'Ben') }).errors, [{ code: 'placeholder_signed', params: { n: 2 } }]);
    assert.deepEqual(apply('1', {}, { expNeeds: 2 }).errors, [{ code: 'exp_needs', params: { n: 2, m: 1 } }]);
    assert.deepEqual(applyCodes('-1', {}, { expNeeds: 2 }), []);
  });
});

describe('type, comment and fields', () => {
  it('changes the type', () => {
    assert.deepEqual(apply('@BarSüd').fields, { type_id: 3 });
    assert.deepEqual(apply('@entrance').fields, { type_id: 2 });
  });

  it('reports only what differs', () => {
    assert.deepEqual(apply('@Bar 10-14 3').fields, {});
    assert.deepEqual(apply('| a & b', { comment_en: 'a &amp; b' }).fields, {});
    assert.deepEqual(apply('|+').fields, {});
  });

  it('replaces, appends and removes the comment', () => {
    const old = { comment_de: 'Alt', comment_en: 'Old' };
    assert.deepEqual(apply('| Tor 3', old).fields, { comment_en: 'Tor 3' });
    assert.deepEqual(apply('| Tor 3', old, { multilingual: true }).fields, { comment_de: 'Tor 3', comment_en: 'Tor 3' });
    assert.deepEqual(apply('2 |+ Tor 3', old, { multilingual: true }).fields, { required: 2, comment_de: 'Alt\n\nTor 3', comment_en: 'Old\n\nTor 3' });
    assert.deepEqual(apply('|+ Tor 3').fields, { comment_en: 'Tor 3' });
    assert.deepEqual(apply('|', old).fields, { comment_de: '', comment_en: '' });
  });

  it('rejects an appended comment that gets too long', () => {
    assert.deepEqual(applyCodes('|+ more', { comment_en: 'x'.repeat(1998) }), ['comment_long']);
  });
});

describe('warnings', () => {
  const a = shift({ id: 1, participants: people('Anna', 'Ben') });
  const b = shift({ id: 2, type_id: 2, start_time: '2026-05-23T14:00:00', participants: people('Anna') });
  const plan = [{ id: 1, shifts: [a] }, { id: 2, shifts: [b] }];
  const warnings = (changes, deleted = []) => {
    const after = new Map(Object.entries(changes).map(([id, text]) => {
      const s = [a, b].find((x) => x.id === +id);
      return [+id, applyShiftChange(s, parseShiftChange(text, ctx).change, ctx).after];
    }));
    return shiftEditWarnings(plan, after, new Set(deleted));
  };

  it('overbooked, type change and long shifts', () => {
    assert.deepEqual(warnings({ 1: '1 @Einlass' }).get(1), [
      { code: 'overbooked', params: { n: 2, m: 1 } },
      { code: 'type_signed', params: { n: 2 } },
    ]);
    assert.deepEqual(warnings({ 2: '10-14' }).get(2)[0], { code: 'double', params: { name: 'Anna', otherId: 1 } });
    assert.ok(warnings({ 1: 'Ende +1d' }).get(1).some((w) => w.code === 'long'));
  });

  it('only new double bookings, on all drafts together', () => {
    assert.equal(warnings({ 1: 'Ende +15m' }).get(1)[0].code, 'double', 'no handover between two types');
    assert.equal(warnings({ 1: '+1h' }).get(1)[0].code, 'double');
    assert.equal(warnings({ 1: '+1h', 2: '+1h' }).size, 0);
    assert.equal(warnings({ 1: '+1h' }, [2]).size, 0);
  });

  it('handovers within one type do not count', () => {
    assert.equal(warnings({ 1: 'Ende +15m @Einlass' }).get(1).some((w) => w.code === 'double'), false);
  });
});
