import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDateTime, serializeDateTime } from '../../internal/web/static/js/datetime.js';
import {
    toAbs, fromAbs, minuteAt, computeEdit, computeNew, isInPlan, applyDraft, setDraft, pruneDraft, MAX_DURATION
} from '../../internal/web/static/js/timeline-edit.js';

const at = (str) => toAbs(parseDateTime(str));
const text = (abs) => serializeDateTime(fromAbs(abs));
const edit = (mode, start, duration, delta, more = {}) => {
    const result = computeEdit({ mode, start: at(start), duration, delta, ...more });
    return [text(result.start), result.duration];
};

test('abs minutes round trip without time zone effects', () => {
    assert.equal(text(at('2025-03-30T02:30:00')), '2025-03-30T02:30:00');
    assert.equal(at('2025-03-30T03:00:00') - at('2025-03-30T02:00:00'), 60);
});

// 09:00-12:00 on 0..180 px, collapsed gap on 190..210 px, 18:00-20:00 on 220..340 px
const spans = [
    { left: 0, right: 180, start: 540, end: 720 },
    { left: 190, right: 210, start: 720, end: 1080, gap: true },
    { left: 220, right: 340, start: 1080, end: 1200 }
];

test('position inside a span is linear', () => {
    assert.equal(minuteAt(spans, 0), 540);
    assert.equal(minuteAt(spans, 90), 630);
    assert.equal(minuteAt(spans, 280), 1140);
});

test('a collapsed gap and the space between spans give the nearer edge', () => {
    assert.equal(minuteAt(spans, 195), 720);
    assert.equal(minuteAt(spans, 205), 1080);
    assert.equal(minuteAt(spans, 183), 720);
    assert.equal(minuteAt(spans, 188), 720);
    assert.equal(minuteAt(spans, 218), 1080);
});

test('outside all spans the outermost normal scale goes on', () => {
    assert.equal(minuteAt(spans, -30), 510);
    assert.equal(minuteAt(spans, 370), 1230);
    const leadingGap = [{ left: 0, right: 20, start: 0, end: 540, gap: true }, { left: 20, right: 80, start: 540, end: 600 }];
    assert.equal(minuteAt(leadingGap, -10), -10);
    assert.equal(minuteAt([], 5), null);
});

test('a move over a collapsed gap jumps the hidden time', () => {
    assert.equal(minuteAt(spans, 280) - minuteAt(spans, 90), 510);
});

test('delta snaps to 15 minutes and odd start minutes survive', () => {
    assert.deepEqual(edit('move', '2025-05-01T09:07:00', 60, 22), ['2025-05-01T09:22:00', 60]);
    assert.deepEqual(edit('move', '2025-05-01T09:07:00', 60, 23), ['2025-05-01T09:37:00', 60]);
    assert.deepEqual(edit('move', '2025-05-01T09:07:00', 60, -5), ['2025-05-01T09:07:00', 60]);
    assert.deepEqual(edit('end', '2025-05-01T09:00:00', 50, 16), ['2025-05-01T09:00:00', 65]);
    assert.deepEqual(edit('start', '2025-05-01T09:00:00', 60, -16), ['2025-05-01T08:45:00', 75]);
});

test('over midnight and across the day boundary', () => {
    assert.deepEqual(edit('move', '2025-05-01T23:00:00', 180, 120), ['2025-05-02T01:00:00', 180]);
    assert.deepEqual(edit('end', '2025-05-01T23:00:00', 60, 90), ['2025-05-01T23:00:00', 150]);
    assert.deepEqual(edit('start', '2025-05-02T00:30:00', 60, -60), ['2025-05-01T23:30:00', 120]);
});

test('a magnet wins over the grid for either edge of a move', () => {
    const targets = [at('2025-05-01T10:10:00')];
    const more = { targets, tolerance: 8 };
    assert.deepEqual(edit('move', '2025-05-01T09:00:00', 60, 66, more), ['2025-05-01T10:10:00', 60]);
    assert.deepEqual(edit('move', '2025-05-01T08:00:00', 60, 72, more), ['2025-05-01T09:10:00', 60]);
    assert.deepEqual(edit('end', '2025-05-01T09:00:00', 60, 5, more), ['2025-05-01T09:00:00', 70]);
    assert.deepEqual(edit('start', '2025-05-01T09:00:00', 120, 66, more), ['2025-05-01T10:10:00', 50]);
    assert.deepEqual(edit('move', '2025-05-01T09:00:00', 60, 30, more), ['2025-05-01T09:30:00', 60]);
});

test('the nearest magnet wins', () => {
    const more = { targets: [at('2025-05-01T09:20:00'), at('2025-05-01T09:25:00')], tolerance: 8 };
    assert.deepEqual(edit('move', '2025-05-01T09:00:00', 60, 24, more), ['2025-05-01T09:25:00', 60]);
});

test('Alt: 5 minutes and no magnets', () => {
    const more = { targets: [at('2025-05-01T09:12:00')], tolerance: 8, free: true };
    assert.deepEqual(edit('move', '2025-05-01T09:00:00', 60, 11, more), ['2025-05-01T09:10:00', 60]);
});

test('minimum and maximum duration', () => {
    assert.deepEqual(edit('end', '2025-05-01T09:00:00', 60, -300), ['2025-05-01T09:00:00', 15]);
    assert.deepEqual(edit('start', '2025-05-01T09:00:00', 60, 300), ['2025-05-01T09:45:00', 15]);
    assert.deepEqual(edit('end', '2025-05-01T09:00:00', 60, MAX_DURATION)[1], MAX_DURATION);
    // a magnet on the other edge would make the shift empty and is ignored
    const more = { targets: [at('2025-05-01T09:00:00')], tolerance: 8 };
    assert.deepEqual(edit('end', '2025-05-01T09:00:00', 60, -58, more), ['2025-05-01T09:00:00', 15]);
    // an existing shorter shift is not stretched by a move of nothing
    assert.deepEqual(edit('end', '2025-05-01T09:00:00', 10, 0), ['2025-05-01T09:00:00', 10]);
});

test('the logical day decides what is outside the plan', () => {
    const inPlan = (time) => isInPlan(at(time), 240, '2025-05-01', '2025-05-03');
    assert.equal(inPlan('2025-05-01T03:59:00'), false);
    assert.equal(inPlan('2025-05-01T04:00:00'), true);
    assert.equal(inPlan('2025-05-04T03:59:00'), true);
    assert.equal(inPlan('2025-05-04T04:00:00'), false);
});

const value = (hour, duration = 60) => ({ start_time: `2025-05-01T${hour}:00:00`, duration });
const types = () => [
    { id: 1, shifts: [{ id: 1, ...value('08'), capacity: 2 }, { id: 2, ...value('10') }] },
    { id: 2, shifts: [{ id: 3, ...value('09') }] }
];

test('without a draft the types are passed through unchanged', () => {
    const list = types();
    assert.equal(applyDraft(list, {}), list);
});

test('a draft overlays time and keeps order, other fields and the source', () => {
    const list = types();
    const draft = setDraft({}, 1, value('08'), value('12'));
    const [first, second] = applyDraft(list, draft);
    assert.deepEqual(first.shifts.map(s => s.id), [2, 1]);
    assert.equal(first.shifts[1].capacity, 2);
    assert.equal(second, list[1]);
    assert.equal(list[0].shifts[0].start_time, value('08').start_time);
});

test('the value before the first change stays, going back to it removes the entry', () => {
    let draft = setDraft({}, 1, value('08'), value('09'));
    draft = setDraft(draft, 1, value('09'), value('10'));
    assert.deepEqual(draft[1], { before: value('08'), after: value('10') });
    assert.deepEqual(setDraft(draft, 1, value('10'), value('08')), {});
});

test('entries of shifts changed or deleted by someone else are dropped', () => {
    let draft = setDraft({}, 1, value('08'), value('12'));
    draft = setDraft(draft, 2, value('10'), value('13'));
    draft = setDraft(draft, 3, value('09'), value('14'));
    const current = new Map([[1, value('08')], [2, value('11')]]);
    const pruned = pruneDraft(draft, current);
    assert.deepEqual(Object.keys(pruned.draft), ['1']);
    assert.deepEqual(pruned.dropped, [2, 3]);
    assert.equal(pruneDraft(pruned.draft, current).draft, pruned.draft);
});

test('computeNew: a drag works in both directions, on the grid and on magnets', () => {
    assert.deepEqual(computeNew({ from: 602, to: 718 }), { start: 600, duration: 120 });
    assert.deepEqual(computeNew({ from: 718, to: 602 }), { start: 600, duration: 120 });
    assert.deepEqual(computeNew({ from: 602, to: 603 }), { start: 600, duration: 15 });
    assert.deepEqual(computeNew({ from: 608, to: 718, targets: [610], tolerance: 5 }), { start: 610, duration: 110 });
    assert.deepEqual(computeNew({ from: 608, to: 718, targets: [610], tolerance: 5, free: true }), { start: 610, duration: 110 });
    assert.deepEqual(computeNew({ from: 612, to: 718, targets: [610], tolerance: 5, free: true }), { start: 610, duration: 110 });
});

test('computeNew: a click starts at the slot under the pointer and lasts an hour', () => {
    assert.deepEqual(computeNew({ from: 614 }), { start: 600, duration: 60 });
    assert.deepEqual(computeNew({ from: 614, targets: [620], tolerance: 8 }), { start: 620, duration: 60 });
});
