import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimetableModel } from '../../internal/web/static/js/timetable-view-model.js';
import { buildTimelineRows } from '../../internal/web/static/js/timeline-view-state.js';

const types = [{ id: 1, title_en: 'Stage', shifts: [] }, { id: 2, title_en: 'Bar', shifts: [] }];
const extraIntervals = { '2026-06-20': [{ start: 600, end: 660 }] };

test('a day with only program times is part of the model', () => {
    const model = buildTimetableModel({ shiftTypes: types, extraIntervals });
    assert.deepEqual(model.days.map(d => d.dateKey), ['2026-06-20']);
    assert.ok(model.days[0].visibleSlots > 0);
    assert.equal(buildTimetableModel({ shiftTypes: types }).days.length, 0);
});

test('a type with program but no shifts has a timeline row', () => {
    const model = buildTimetableModel({ shiftTypes: types, extraIntervals });
    assert.deepEqual(buildTimelineRows(model, new Map([[2, new Map()]])).map(r => [r.id, r.index]), [[2, 1]]);
    assert.deepEqual(buildTimelineRows(model), []);
});
