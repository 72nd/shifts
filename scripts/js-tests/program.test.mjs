import test from 'node:test';
import assert from 'node:assert/strict';
import { coverage, groupByDay, itemProblems, shiftForGap, movePatches, typePatches, itemsByShift } from '../../internal/web/static/js/program.js';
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

const problems = it => itemProblems(it, types).map(p => [p.kind, p.typeId,
    serializeDateTime(p.from).slice(11, 16), serializeDateTime(p.to).slice(11, 16)]);

test('problems of an item: no type, no shift at all, gaps per type', () => {
    assert.deepEqual(problems(item('2026-07-18T14:00:00', 60, [])), [['no_type', null, '14:00', '15:00']]);
    assert.deepEqual(problems(item('2026-07-18T09:00:00', 60, [1, 2])), [['no_shift', 1, '09:00', '10:00']]);
    assert.deepEqual(problems(item('2026-07-18T14:30:00', 60, [1, 3])),
        [['gap', 1, '15:00', '15:30'], ['no_shift', 3, '14:30', '15:30']]);
    assert.deepEqual(problems(item('2026-07-18T14:00:00', 60, [1])), []);
});

test('a shift for a gap is rounded up to quarter hours', () => {
    const [gap] = itemProblems(item('2026-07-18T15:00:00', 50, [1]), types);
    assert.equal(shiftForGap(gap).duration, 60);
});

test('moving and retyping items for a batch', () => {
    const items = [{ id: 7, start_time: '2026-07-18T23:50:00', type_ids: [2, 1] }, { id: 8, start_time: '2026-07-18T10:00:00', type_ids: [] }];
    assert.deepEqual(movePatches(items, 15).map(p => p.start_time), ['2026-07-19T00:05:00', '2026-07-18T10:15:00']);
    assert.deepEqual(typePatches(items, 'add', [1]), [{ id: 8, type_ids: [1] }]);
    assert.deepEqual(typePatches(items, 'remove', [1]), [{ id: 7, type_ids: [2] }]);
    assert.deepEqual(typePatches(items, 'replace', [2, 1]), [{ id: 8, type_ids: [1, 2] }]);
});

test('itemsByShift: items per shift id by linked type and overlap, shifts without any are left out', () => {
    const planTypes = [
        { id: 1, shifts: [{ id: 10, ...shift('2026-07-18T14:00:00', 240) }, { id: 11, ...shift('2026-07-18T18:00:00', 60) }] },
        { id: 2, shifts: [{ id: 20, ...shift('2026-07-18T14:00:00', 240) }] },
        { id: 3 },
    ];
    const items = [
        { id: 2, ...item('2026-07-18T15:00:00', 30, [1]) },
        { id: 1, ...item('2026-07-18T13:30:00', 60, [1, 2]) },
        { id: 3, ...item('2026-07-18T17:30:00', 60, [1]) }, // across the handover: in both shifts
        { id: 4, ...item('2026-07-18T19:00:00', 60, [1]) }, // starts when the last shift ends
        { id: 5, ...item('2026-07-18T15:00:00', 60, []) },
    ];
    const result = itemsByShift(planTypes, items);
    assert.deepEqual([...result].map(([id, list]) => [id, list.map(i => i.id)]),
        [[10, [1, 2, 3]], [11, [3]], [20, [1]]]);
    assert.deepEqual(itemsByShift(planTypes, []), new Map());
});
