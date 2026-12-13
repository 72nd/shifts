// Time grid of one logical day for the PDF layouts (E7 heatmap, later E9 timeline overview). Pure functions, no DOM.
//
// All times are floating wall clock (datetime.js). A logical day starts at the plan's day boundary, so every minute
// value here is an OFFSET in minutes from the start of the logical day (0 .. 1440); a shift after midnight but before
// the boundary of the next day has an offset beyond 1440 minus the boundary and still belongs to the same day.
// The caller passes the day boundary in minutes (`boundaryMinutes(plan.day_boundary_time)` from stats/compute.js).
//
// Interface:
//   shiftOffsets(shift, dayKey, boundary)  -> { from, to }
//       Offsets of a shift (API shift with start_time and duration) on the logical day `dayKey` ("YYYY-MM-DD").
//       A shift running past the end of the logical day is cut at 1440.
//   gridSpan(items, boundary, minMinutes)  -> { startMin, endMin }
//       Offsets of the grid covering all `items` ({ from, to }), rounded to full wall-clock hours (the boundary may be
//       no full hour), clamped to the day and at least `minMinutes` long (default 360). Empty list: 0..minMinutes.
//   gridStep(items)                        -> 60 | 30 | 15
//       Coarsest slot length (minutes) at which every start and end of the items lies on a slot edge.
//   gridSlots(span, step)                  -> [{ from, to }]
//       Slots of `step` minutes from startMin to endMin.
//   slotItems(items, slot)                 -> items that run during the slot (overlap of at least one minute)
//   clockDate(dayKey, offset, boundary)    -> Date (floating) with the wall clock at the offset; format with formatTime
//   isMidnight(offset, boundary)           -> true if the wall clock at the offset is 00:00
//   minuteToX(minute, span, width)         -> x position (same unit as width) of an offset in a grid of `width`
//
// Overlapping shifts in one row (lanes) are NOT handled here; E9 takes assignOverlapLanes from
// timetable-view-layout.js, the heatmap sums overlapping shifts per slot instead.

import { parseDate, parseDateTime, addMinutes } from '../datetime.js';

export const DAY_MINUTES = 24 * 60;

export function shiftOffsets(shift, dayKey, boundary) {
    const base = parseDate(dayKey).getTime() + boundary * 60000;
    const from = (parseDateTime(shift.start_time).getTime() - base) / 60000;
    return { from: Math.max(0, from), to: Math.min(DAY_MINUTES, from + shift.duration) };
}

export function gridSpan(items, boundary, minMinutes = 360) {
    if (!items.length) return { startMin: 0, endMin: minMinutes };
    const first = Math.min(...items.map((i) => i.from));
    const last = Math.max(...items.map((i) => i.to));
    // round in wall-clock terms: the boundary may not be a full hour
    const startMin = Math.max(0, Math.floor((first + boundary) / 60) * 60 - boundary);
    let endMin = Math.min(DAY_MINUTES, Math.ceil((last + boundary) / 60) * 60 - boundary);
    if (endMin - startMin < minMinutes) endMin = Math.min(DAY_MINUTES, startMin + minMinutes);
    if (endMin - startMin < minMinutes) return { startMin: Math.max(0, endMin - minMinutes), endMin };
    return { startMin, endMin };
}

export function gridStep(items, boundary = 0) {
    for (const step of [60, 30]) {
        if (items.every((i) => (i.from + boundary) % step === 0 && (i.to + boundary) % step === 0)) return step;
    }
    return 15;
}

export function gridSlots({ startMin, endMin }, step) {
    const slots = [];
    for (let from = startMin; from < endMin; from += step) slots.push({ from, to: Math.min(from + step, endMin) });
    return slots;
}

export function slotItems(items, slot) {
    return items.filter((i) => i.from < slot.to && i.to > slot.from);
}

export function clockDate(dayKey, offset, boundary) {
    return addMinutes(parseDate(dayKey), boundary + offset);
}

export function isMidnight(offset, boundary) {
    return (offset + boundary) % DAY_MINUTES === 0;
}

export function minuteToX(minute, { startMin, endMin }, width) {
    return ((minute - startMin) / (endMin - startMin)) * width;
}
