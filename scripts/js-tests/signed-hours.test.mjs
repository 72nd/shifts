import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, shiftCounts } from '../../internal/web/static/js/coordinate/model.js';

test('a person has the hours of Einsätze and of all entries that are not declined', () => {
    const shift = (id, hour, popularity, status) => ({
        id, start_time: `2027-01-01T${hour}:00`, duration: 120, required: 2, popularity,
        participants: [{ name: 'Ada', status }],
    });
    const types = [{ id: 1, shifts: [
        shift(1, '08', 'normal', 'signed_up'),
        shift(2, '12', 'popular', 'signed_up'), // open wish
        shift(3, '16', 'normal', 'declined'),
    ] }];
    const person = buildModel({}, types, []).persons.get('ada');
    assert.equal(person.hours, 2);
    assert.equal(person.signedHours, 4);
});

test('shift numbers: fixed, open that day and open in total, per type of the shift and overall', () => {
    const shift = (id, day, popularity) => ({
        id, start_time: `2027-01-0${day}T${String(8 + id).padStart(2, '0')}:00`, duration: 60, required: 2, popularity,
        participants: [{ name: 'Ada', status: 'signed_up' }],
    });
    const types = [
        { id: 1, shifts: [shift(1, 1, 'normal'), shift(2, 1, 'popular'), shift(3, 2, 'popular')] },
        { id: 2, shifts: [shift(4, 1, 'popular'), shift(5, 2, 'normal')] },
    ];
    const model = buildModel({}, types, []);
    assert.deepEqual(shiftCounts(model.persons.get('ada'), model.shifts.get(1)), [
        { id: 'type', fixed: 1, day: 1, open: 2 },
        { id: 'all', fixed: 2, day: 2, open: 3 },
    ]);
});
