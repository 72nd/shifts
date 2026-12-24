/**
 * Program items (talks, acts) and how they relate to shifts. Pure functions, no DOM.
 *
 * An item belongs to a shift if the shift's type is linked to the item and their times overlap. All
 * times are floating event times (see datetime.js).
 */
import { parseDateTime, serializeDateTime, addMinutes, logicalDay, dateKey } from './datetime.js';

function span(startTime, duration) {
    const start = parseDateTime(startTime);
    return { from: start, to: addMinutes(start, duration) };
}

/**
 * The parts of an item that no shift of a linked type covers.
 *
 * @param {{start_time: string, duration: number, type_ids: number[]}} item
 * @param {{id: number, shifts?: {start_time: string, duration: number}[]}[]} types shift types with shifts
 * @returns {{typeId: number, whole: boolean, gaps: {from: Date, to: Date}[]}[]} only linked types with a
 *     gap; `whole` means that no shift of the type touches the item. Unknown type IDs are ignored.
 */
export function coverage(item, types) {
    const { from, to } = span(item.start_time, item.duration);
    const result = [];
    for (const typeId of item.type_ids) {
        const type = types.find(t => t.id === typeId);
        if (!type) continue;
        const shifts = (type.shifts || [])
            .map(s => span(s.start_time, s.duration))
            .filter(s => s.from < to && s.to > from)
            .sort((a, b) => a.from - b.from);
        const gaps = [];
        let covered = from;
        for (const shift of shifts) {
            if (shift.from > covered) gaps.push({ from: covered, to: shift.from });
            if (shift.to > covered) covered = shift.to;
        }
        if (covered < to) gaps.push({ from: covered, to });
        if (gaps.length) result.push({ typeId, whole: shifts.length === 0, gaps });
    }
    return result;
}

/**
 * Items grouped by logical day, days and items in time order.
 *
 * @param {{id: number, start_time: string}[]} items
 * @param {number} boundaryMinutes the plan's day boundary in minutes after midnight
 * @returns {{day: string, items: object[]}[]} day as YYYY-MM-DD
 */
export function groupByDay(items, boundaryMinutes) {
    // Offsetless time strings sort correctly as text
    const sorted = [...items].sort((a, b) => a.start_time.localeCompare(b.start_time) || a.id - b.id);
    const groups = [];
    for (const item of sorted) {
        const day = dateKey(logicalDay(parseDateTime(item.start_time), boundaryMinutes));
        if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
        groups.at(-1).items.push(item);
    }
    return groups;
}

/**
 * What the organisers still have to do for an item: no linked type at all, no shift of the linked types,
 * or gaps in them. One entry per gap; a single "no_shift" if no linked type has any shift.
 *
 * @returns {{kind: 'no_type'|'no_shift'|'gap', typeId: number|null, from: Date, to: Date}[]}
 */
export function itemProblems(item, types) {
    const { from, to } = span(item.start_time, item.duration);
    if (!item.type_ids.length) return [{ kind: 'no_type', typeId: null, from, to }];
    const found = coverage(item, types);
    const linked = item.type_ids.filter(id => types.some(t => t.id === id)).length;
    if (found.length === linked && found.every(c => c.whole)) {
        return found.length ? [{ kind: 'no_shift', typeId: found[0].typeId, from, to }] : [];
    }
    return found.flatMap(c => c.gaps.map(gap => ({ kind: c.whole ? 'no_shift' : 'gap', typeId: c.typeId, ...gap })));
}

/** Start and length (in quarter hours) of a shift that closes a gap. */
export function shiftForGap({ from, to }) {
    return { start: from, duration: Math.ceil((to - from) / 900000) * 15 };
}

/** Batch changes that move items by some minutes. */
export function movePatches(items, minutes) {
    return items.map(i => ({ id: i.id, start_time: serializeDateTime(addMinutes(parseDateTime(i.start_time), minutes)) }));
}

/**
 * Batch changes of the linked shift types; items that would not change are left out.
 *
 * @param {'add'|'remove'|'replace'} mode
 * @returns {{id: number, type_ids: number[]}[]}
 */
export function typePatches(items, mode, typeIds) {
    const patches = [];
    for (const item of items) {
        const next = new Set(mode === 'replace' ? [] : item.type_ids);
        for (const id of typeIds) {
            if (mode === 'remove') next.delete(id);
            else next.add(id);
        }
        const sorted = [...next].sort((a, b) => a - b);
        if (sorted.join() !== [...item.type_ids].sort((a, b) => a - b).join()) patches.push({ id: item.id, type_ids: sorted });
    }
    return patches;
}
