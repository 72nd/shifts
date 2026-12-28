import test from 'node:test';
import assert from 'node:assert/strict';
import { FilterManager } from '../../internal/web/static/js/filter-manager.js';
import { buildTimetableModel } from '../../internal/web/static/js/timetable-view-model.js';

globalThis.window ??= {}; // the view model looks up names through window

const shift = (id, start) => ({ id, start_time: start, duration_minutes: 60, required: 1, participants: [] });
const types = [
    { id: 1, title_en: 'Stage', shifts: [shift(1, '2026-06-19T10:00:00')] },
    { id: 2, title_en: 'Bar', shifts: [shift(2, '2026-06-20T10:00:00')] }
];

test('a hidden type leaves no column and no day of its own, the others keep their colour', () => {
    const model = buildTimetableModel({ shiftTypes: types, isTypeHidden: id => id === 1 });
    assert.deepEqual(model.normalizedTypes.map(t => [t.id, t.tone]), [[2, 1]]);
    assert.deepEqual(model.days.map(d => d.dateKey), ['2026-06-20']);
    assert.deepEqual(model.days[0].columns.map(c => c.typeId), [2]);
});

test('the type filter alone highlights nothing, but still counts as an active filter', () => {
    const filters = new FilterManager();
    filters.toggleType(1);
    assert.equal(filters.hasActiveFilters(), true);
    assert.equal(filters.hasShiftFilters(), false);
    filters.toggleStatus('empty');
    assert.equal(filters.hasShiftFilters(), true);
});
