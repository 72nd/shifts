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

test('only shifts that overlap share lanes (clusterLanes)', () => {
    const a = { startMinutes: 0, endMinutes: 60, durationMinutes: 60 };
    const b = { startMinutes: 30, endMinutes: 90, durationMinutes: 60 };
    const c = { startMinutes: 200, endMinutes: 260, durationMinutes: 60 };
    const count = assignOverlapLanes([a, b, c]);
    assert.equal(count, 2);
    assert.equal(a.clusterLanes, 2);
    assert.equal(b.clusterLanes, 2);
    assert.equal(c.clusterLanes, 1);
});
