import test from 'node:test';
import assert from 'node:assert/strict';
import { personLines, visibleFieldValues } from '../../internal/web/static/js/field-values.js';

const plan = {
    coordination_enabled: true,
    attendance_mode: 'optional',
    fields: [
        { id: 1, kind: 'text', label_de: 'Notiz', editable_by: 'admin', visible_to_participants: false },
        { id: 2, kind: 'boolean', label_de: 'Ersthilfe', editable_by: 'participant' },
    ],
};

test('admins see hidden fields and the general data', () => {
    const person = { available_from: '2026-07-18T09:00:00', available_until: null, target_minutes: 90, values: { 1: 'x' } };
    const lines = personLines(plan, person, 'de', key => key);
    assert.deepEqual(lines.map(l => l.id), ['from', 'target', 1, 2]);
    assert.equal(lines[1].value, '1,5');
    assert.equal(lines[3].value, 'no');
});

test('participants see no hidden fields', () => {
    assert.deepEqual(visibleFieldValues(plan, { 1: 'x' }, 'de', { yes: 'Ja', no: 'Nein' }), []);
});
