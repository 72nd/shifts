import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel } from '../../internal/web/static/js/coordinate/model.js';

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
