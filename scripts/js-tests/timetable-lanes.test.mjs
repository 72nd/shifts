import test from 'node:test';
import assert from 'node:assert/strict';
import { assignOverlapLanes } from '../../internal/web/static/js/timetable-view-layout.js';

test('a continuation keeps the fixed lane and other shifts use the free lanes', () => {
    const continuation = { startMinutes: 0, endMinutes: 120, durationMinutes: 120, fixedLane: 1 };
    const other = { startMinutes: 30, endMinutes: 90, durationMinutes: 60 };
    const later = { startMinutes: 200, endMinutes: 260, durationMinutes: 60 };
    const count = assignOverlapLanes([other, continuation, later]);
    assert.equal(continuation.laneIndex, 1);
    assert.equal(other.laneIndex, 0);
    assert.equal(later.laneIndex, 0);
    assert.equal(count, 2);
});
