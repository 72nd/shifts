import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, itemsForShift, timelineProgram } from '../../internal/web/static/js/program.js';

const item = (id, start_time, duration, type_ids = [1]) => ({ id, start_time, duration, type_ids });

test('durations are written compactly', () => {
    assert.equal(formatDuration(45), '45′');
    assert.equal(formatDuration(60), '1 h');
    assert.equal(formatDuration(90), '1 h 30′');
});

test('a shift gets the items of its type that overlap it, in time order', () => {
    const shift = { typeId: 1, startTime: '2026-07-18T14:00:00', lengthMinutes: 240 };
    const items = [
        item(1, '2026-07-18T17:30:00', 60),
        item(2, '2026-07-18T13:30:00', 45),
        item(3, '2026-07-18T13:00:00', 60), // ends where the shift starts
        item(4, '2026-07-18T18:00:00', 60), // starts where the shift ends
        item(5, '2026-07-18T15:00:00', 30, [2]),
    ];
    assert.deepEqual(itemsForShift(shift, items).map(i => i.id), [2, 1]);
});

test('overlapping items of a type share one part, adjoining ones do not', () => {
    const parts = timelineProgram([
        item(1, '2026-07-18T14:00:00', 60),
        item(2, '2026-07-18T14:30:00', 60),
        item(3, '2026-07-18T15:30:00', 30),
    ], 0).get(1).get('2026-07-18');
    assert.deepEqual(parts.map(p => [p.ids, p.start, p.end]), [[[1, 2], 840, 930], [[3], 930, 960]]);
});

test('an item over the day boundary is split, the longer part carries the title', () => {
    const days = timelineProgram([item(1, '2026-07-19T03:00:00', 180)], 240).get(1);
    const [first] = days.get('2026-07-18');
    const [second] = days.get('2026-07-19');
    assert.deepEqual([first.start, first.end, first.continues, first.isMain], [1380, 1440, true, false]);
    assert.deepEqual([second.start, second.end, second.isContinuation, second.isMain], [0, 120, true, true]);
});

test('an item of several types is in each of their rows; without a type in none', () => {
    const rows = timelineProgram([item(1, '2026-07-18T14:00:00', 60, [1, 2]), item(2, '2026-07-18T14:00:00', 60, [])], 0);
    assert.deepEqual([...rows.keys()], [1, 2]);
});
