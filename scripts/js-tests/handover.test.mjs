import test from 'node:test';
import assert from 'node:assert/strict';
import { isHandover, isDoubleBooking } from '../../internal/web/static/js/shift-overlap.js';
import { assignOverlapLanes, markHandovers } from '../../internal/web/static/js/timetable-view-layout.js';
import { buildTimetableModel } from '../../internal/web/static/js/timetable-view-model.js';
import { findShiftWarnings } from '../../internal/web/static/js/stats/compute.js';

const box = (startMinutes, length, extra = {}) => ({
    startMinutes, endMinutes: startMinutes + length, durationMinutes: length,
    lengthMinutes: length, overflowMinutes: 0, ...extra
});

test('a handover is a short partial overlap', () => {
    assert.equal(isHandover(0, 120, 105, 240), true);
    assert.equal(isHandover(105, 240, 0, 120), true, 'order does not matter');
    assert.equal(isHandover(0, 120, 100, 240), true, '20 minutes');
    assert.equal(isHandover(0, 120, 99, 240), false, '21 minutes');
    assert.equal(isHandover(0, 120, 120, 240), false, 'back to back');
    assert.equal(isHandover(0, 120, 0, 15), false, 'same start');
    assert.equal(isHandover(0, 120, 60, 75), false, 'nested');
    assert.equal(isHandover(0, 30, 15, 120), false, 'half of the shorter shift');
});

test('a double booking is every other overlap', () => {
    assert.equal(isDoubleBooking(0, 120, 105, 240, true), false);
    assert.equal(isDoubleBooking(0, 120, 60, 240, true), true);
    assert.equal(isDoubleBooking(0, 120, 120, 240, true), false);
});

test('markHandovers cuts the earlier box and keeps one lane', () => {
    const a = box(0, 120);
    const b = box(105, 135);
    markHandovers([b, a]);
    assert.equal(a.endMinutes, 105);
    assert.equal(a.durationMinutes, 105);
    assert.equal(a.handoverNextMinutes, 15);
    assert.equal(b.handoverMinutes, 15);
    assert.equal(assignOverlapLanes([a, b]), 1);
});

test('the following shift stays in the lane of the previous one', () => {
    const other = box(0, 60);
    const a = box(0, 180);
    const b = box(165, 120);
    markHandovers([other, a, b]);
    assignOverlapLanes([other, a, b]);
    assert.equal(b.laneIndex, a.laneIndex);
});

test('three shifts at the same time stay in lanes', () => {
    const shifts = [box(0, 120), box(105, 135), box(100, 200)];
    markHandovers(shifts);
    assert.ok(shifts.every(s => !s.handoverMinutes && !s.handoverNextMinutes));
    assert.equal(shifts[0].endMinutes, 120);
});

test('a chain of handovers', () => {
    const shifts = [box(0, 120), box(105, 135), box(225, 120)];
    markHandovers(shifts);
    assert.deepEqual(shifts.map(s => s.durationMinutes), [105, 120, 120]);
    assert.equal(assignOverlapLanes(shifts), 1);
});

test('no overlap warning for a handover, the break still counts as none', () => {
    const at = (id, from, to) => ({
        id, start: new Date(Date.UTC(2026, 0, 1, 0, from)), end: new Date(Date.UTC(2026, 0, 1, 0, to)),
        minutes: to - from, day: '2026-01-01'
    });
    assert.deepEqual(findShiftWarnings([at(1, 0, 120), at(2, 105, 240)], null, null), []);
    assert.deepEqual(findShiftWarnings([at(1, 0, 120), at(2, 105, 240)], 60, null),
        [{ kind: 'rest', shiftIds: [1, 2], minutes: 0 }]);
    assert.equal(findShiftWarnings([at(1, 0, 120), at(2, 60, 240)], null, null)[0].kind, 'overlap');
});

globalThis.window ??= {}; // the view model looks up names through window

test('with handovers switched off, the shifts stand side by side', () => {
    const shift = (id, start, duration) => ({ id, start_time: start, duration, participants: [] });
    const shiftTypes = [{
        id: 1, title_en: 'Bar',
        shifts: [shift(1, '2026-07-03T10:00:00', 120), shift(2, '2026-07-03T11:45:00', 120)]
    }];
    const boxes = plan => buildTimetableModel({ shiftTypes, plan }).days[0].columns[0].shifts;

    const on = boxes({});
    assert.equal(on[1].handoverMinutes, 15);
    assert.equal(on[1].laneIndex, on[0].laneIndex);

    const off = boxes({ show_handovers: false });
    assert.equal(off[1].handoverMinutes, undefined);
    assert.equal(off[0].durationMinutes, 120);
    assert.notEqual(off[1].laneIndex, off[0].laneIndex);
});

test('a short overlap between two types is a double booking', () => {
    assert.equal(isDoubleBooking(0, 120, 105, 240, false), true);
    assert.equal(isDoubleBooking(0, 120, 120, 240, false), false, 'back to back');
    const at = (id, typeId, from, to) => ({
        id, typeId, start: new Date(Date.UTC(2026, 0, 1, 0, from)), end: new Date(Date.UTC(2026, 0, 1, 0, to)),
        minutes: to - from, day: '2026-01-01'
    });
    assert.deepEqual(findShiftWarnings([at(1, 1, 0, 120), at(2, 2, 105, 240)], null, null),
        [{ kind: 'overlap', shiftIds: [1, 2], minutes: 15 }]);
});
