// Derives who has which shift for the personal plan (E2) from the JSON export. Used by the export modal only
// (the builder `personal-plan.js` stays pure and receives the result as `opts.people`).
// The rule "assignment (Einsatz) or open wish" is not reimplemented: it comes from buildModel() of the coordination.

import { buildModel } from '../coordinate/model.js';

/**
 * @param {object} data ExportData as delivered by the JSON export
 * @returns {Array<{name: string, entries: Array<{shiftId: number, wish: boolean}>}>}
 *   every person with at least one participation, sorted by name; entries are Einsätze (`wish: false`) and open
 *   wishes (`wish: true`). Declined participations are left out (they are never printed).
 */
export function personalPeople(data) {
    const types = (data.shift_types || []).map((type) => ({
        ...type,
        shifts: (type.shift_days || []).flatMap((day) => day.shifts || []),
    }));
    const model = buildModel(data.plan, types, []);
    const people = new Map();
    for (const person of model.persons.values()) people.set(person.key, { name: person.name, entries: [] });
    for (const cs of model.shifts.values()) {
        for (const key of cs.assigned) people.get(key)?.entries.push({ shiftId: cs.id, wish: false });
        for (const key of cs.wishes) people.get(key)?.entries.push({ shiftId: cs.id, wish: true });
    }
    return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}
