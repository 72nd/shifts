import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats } from '../../internal/web/static/js/stats/compute.js';

const shift = (id, required, names) => ({
    id, required, duration: 120, start_time: `2024-12-20T${10 + id}:00:00`,
    participants: names.map(name => ({ name, status: 'signed_up' })),
});

test('totals: filled hours of required hours ignore overbooking and unlimited shifts', () => {
    const plan = { start_date: '2024-12-20', time_zone: 'Europe/Berlin', day_boundary_time: '04:00' };
    const types = [{ id: 1, title_de: 'Bar', title_en: 'Bar', shifts: [
        shift(1, 2, ['a']),
        shift(2, 1, ['b', 'c']), // overbooked
        shift(3, -1, ['d']), // unlimited
    ] }];
    const { totals } = computeStats(plan, types, { typeIds: [], days: [] }, new Date(Date.UTC(2024, 11, 1)));
    assert.equal(totals.filledCapped, 2);
    assert.equal(totals.required, 3);
    assert.equal(totals.filledCappedMinutes, 240);
    assert.equal(totals.requiredMinutes, 360);
});
