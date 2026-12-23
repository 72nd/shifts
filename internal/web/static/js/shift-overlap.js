// When two overlapping shifts are a handover and when a double booking. Used by the timetable and
// timeline (drawing) and by every overlap warning. All times in minutes on a common scale.

export const HANDOVER_MAX_MINUTES = 20;

/**
 * A handover: one shift starts later and ends later than the other, and they share at most
 * HANDOVER_MAX_MINUTES, which is less than half of the shorter one.
 */
export function isHandover(startA, endA, startB, endB) {
    if (startA === startB) return false;
    const [firstStart, firstEnd, secondStart, secondEnd] = startA < startB
        ? [startA, endA, startB, endB]
        : [startB, endB, startA, endA];
    const shared = firstEnd - secondStart;
    return secondEnd > firstEnd && shared > 0 && shared <= HANDOVER_MAX_MINUTES
        && shared * 2 < Math.min(firstEnd - firstStart, secondEnd - secondStart);
}

/** Two shifts one person cannot do both: they overlap by more than a handover. */
export function isDoubleBooking(startA, endA, startB, endB) {
    return startA < endB && startB < endA && !isHandover(startA, endA, startB, endB);
}
