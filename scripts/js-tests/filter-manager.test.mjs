import test from 'node:test';
import assert from 'node:assert/strict';
import { FilterManager } from '../../internal/web/static/js/filter-manager.js';

const early = { id: 1, start_time: '2026-07-18T09:00:00', required: 2, participants: [{ name: 'Alex' }, { name: 'Kim' }] };
const late = { id: 2, start_time: '2026-07-18T15:00:00', required: 2, participants: [] };
const nextDay = { id: 3, start_time: '2026-07-19T09:00:00', required: 2, participants: [{ name: 'Sam' }] };
const types = [{
    id: 7,
    shifts: [early, late, nextDay],
    shiftsByDate: [{ date: '2026-07-18', shifts: [early, late] }, { date: '2026-07-19', shifts: [nextDay] }],
}];

// The grouped list renders shiftsByDate, not shifts
const listed = (filters) => {
    const manager = new FilterManager();
    Object.assign(manager, filters);
    return manager.filterShiftTypes(types)[0].shiftsByDate.map(g => [g.date, g.shifts.map(s => s.id)]);
};

test('without filters the grouped list shows every shift', () => {
    assert.deepEqual(listed({}), [['2026-07-18', [1, 2]], ['2026-07-19', [3]]]);
});

test('day, status and name filters reach the grouped list, days without a match disappear', () => {
    assert.deepEqual(listed({ selectedDays: ['2026-07-19'] }), [['2026-07-19', [3]]]);
    assert.deepEqual(listed({ selectedStatuses: ['empty'] }), [['2026-07-18', [2]]]);
    assert.deepEqual(listed({ searchQuery: 'alex' }), [['2026-07-18', [1]]]);
    assert.deepEqual(listed({ searchQuery: 'nobody' }), []);
});
