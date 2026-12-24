import test from 'node:test';
import assert from 'node:assert/strict';
import { coverage, groupByDay } from '../../internal/web/static/js/program.js';
import { serializeDateTime } from '../../internal/web/static/js/datetime.js';

const shift = (start_time, duration) => ({ start_time, duration });
const types = [
    { id: 1, shifts: [shift('2026-07-18T16:00:00', 60), shift('2026-07-18T14:00:00', 60)] },
    { id: 2, shifts: [shift('2026-07-18T22:00:00', 360)] },
    { id: 3 },
];
const item = (start_time, duration, type_ids) => ({ start_time, duration, type_ids });
const plain = result => result.map(r => ({
    ...r, gaps: r.gaps.map(g => [serializeDateTime(g.from).slice(11, 16), serializeDateTime(g.to).slice(11, 16)]),
}));

test('gaps before, between and after the shifts of a type', () => {
    assert.deepEqual(plain(coverage(item('2026-07-18T13:30:00', 240, [1]), types)), [
        { typeId: 1, whole: false, gaps: [['13:30', '14:00'], ['15:00', '16:00'], ['17:00', '17:30']] },
    ]);
});

test('covered items have no gaps, also over midnight', () => {
    assert.deepEqual(coverage(item('2026-07-18T14:00:00', 60, [1]), types), []);
    assert.deepEqual(coverage(item('2026-07-18T23:30:00', 120, [2]), types), []);
});

test('each linked type is judged on its own; unknown types and items without types give nothing', () => {
    assert.deepEqual(plain(coverage(item('2026-07-18T14:00:00', 60, [1, 3, 99]), types)), [
        { typeId: 3, whole: true, gaps: [['14:00', '15:00']] },
    ]);
    assert.deepEqual(coverage(item('2026-07-18T14:00:00', 60, []), types), []);
});

test('groups by logical day in time order', () => {
    const items = [
        { id: 3, start_time: '2026-07-19T10:00:00' },
        { id: 2, start_time: '2026-07-19T02:00:00' },
        { id: 1, start_time: '2026-07-18T20:00:00' },
    ];
    assert.deepEqual(groupByDay(items, 240).map(g => [g.day, g.items.map(i => i.id)]),
        [['2026-07-18', [1, 2]], ['2026-07-19', [3]]]);
    assert.deepEqual(groupByDay(items, 0).map(g => g.day), ['2026-07-18', '2026-07-19']);
});
