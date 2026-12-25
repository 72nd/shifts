// Pure helpers of the timeline edit mode (no DOM, no Alpine), tested in scripts/js-tests/timeline-edit.test.mjs.
// "abs" is the floating wall clock in minutes: date.getTime() / 60000 of a datetime.js value.
import { dateKey, logicalDay } from './datetime.js';

const MS_MINUTE = 60 * 1000;
export const GRID_MINUTES = 15; // step of a drag
export const FREE_GRID_MINUTES = 5; // step with Alt, without magnets
export const MIN_DURATION = 15;
export const CLICK_DURATION = 60; // new shift from a click without a drag
export const MAX_DURATION = 31 * 24 * 60; // like MaxShiftDuration in internal/validation

/** @param {Date} date floating date of datetime.js @returns {number} abs minutes */
export function toAbs(date) {
    return date.getTime() / MS_MINUTE;
}

/** @param {number} abs @returns {Date} floating date of datetime.js */
export function fromAbs(abs) {
    return new Date(abs * MS_MINUTE);
}

/**
 * Time under a horizontal position. Linear inside a normal span; inside a collapsed gap or between
 * two spans the time of the nearer edge; outside all spans the scale of the outermost normal span
 * goes on from the outer edge.
 * @param {{left:number, right:number, start:number, end:number, gap?:boolean}[]} spans sorted, px and abs minutes
 * @param {number} x px in the same coordinates as the spans
 * @returns {number|null} abs minutes; null without spans
 */
export function minuteAt(spans, x) {
    if (!spans.length) return null;
    const first = spans[0];
    const last = spans[spans.length - 1];
    const perPx = (span) => (span && span.right > span.left ? (span.end - span.start) / (span.right - span.left) : 0);

    if (x < first.left) return first.start + (x - first.left) * perPx(spans.find((s) => !s.gap));
    if (x > last.right) {
        let normal;
        for (const span of spans) if (!span.gap) normal = span;
        return last.end + (x - last.right) * perPx(normal);
    }

    let previous = first;
    for (const span of spans) {
        if (x < span.left) return x - previous.right <= span.left - x ? previous.end : span.start;
        if (x <= span.right) {
            if (span.gap) return x - span.left <= span.right - x ? span.start : span.end;
            return span.start + (x - span.left) * perPx(span);
        }
        previous = span;
    }
    return last.end;
}

/**
 * New start and duration of a drag or key step. The grid applies to the delta, so an odd start
 * minute survives a move. A target within the tolerance of a moved edge wins over the grid.
 * A shift that is already shorter than MIN_DURATION may keep its length.
 * @param {object} edit
 * @param {'move'|'start'|'end'} edit.mode
 * @param {number} edit.start abs minutes before the edit
 * @param {number} edit.duration minutes before the edit
 * @param {number} edit.delta pointer movement in minutes
 * @param {number[]} [edit.targets] magnet times in abs minutes
 * @param {number} [edit.tolerance] magnet reach in minutes
 * @param {boolean} [edit.free] fine grid and no magnets
 * @returns {{start:number, duration:number}}
 */
export function computeEdit({ mode, start, duration, delta, targets = [], tolerance = 0, free = false }) {
    const min = Math.min(MIN_DURATION, duration);
    const durationFor = (by) => (mode === 'start' ? duration - by : mode === 'end' ? duration + by : duration);
    const valid = (by) => durationFor(by) >= min && durationFor(by) <= MAX_DURATION;

    const step = free ? FREE_GRID_MINUTES : GRID_MINUTES;
    let by = Math.round(delta / step) * step || 0; // no -0

    if (!free) {
        const edges = mode === 'start' ? [start] : mode === 'end' ? [start + duration] : [start, start + duration];
        let best = Infinity;
        for (const edge of edges) {
            for (const target of targets) {
                const distance = Math.abs(edge + delta - target);
                if (distance <= tolerance && distance < best && valid(target - edge)) {
                    best = distance;
                    by = target - edge;
                }
            }
        }
    }

    if (mode === 'move') return { start: start + by, duration };
    const length = Math.min(Math.max(durationFor(by), min), MAX_DURATION);
    return { start: mode === 'start' ? start + duration - length : start, duration: length };
}

/** Nearest target within the tolerance, else the grid; `free`: fine grid and no magnets. */
function snap(abs, { targets, tolerance, free }, round = Math.round) {
    if (!free) {
        let best = null;
        for (const target of targets) {
            const distance = Math.abs(abs - target);
            if (distance <= tolerance && (best === null || distance < Math.abs(abs - best))) best = target;
        }
        if (best !== null) return best;
    }
    const step = free ? FREE_GRID_MINUTES : GRID_MINUTES;
    return round(abs / step) * step;
}

/**
 * Start and duration of a new shift. A drag works in both directions; without `to` it was a click,
 * which starts at the slot under the pointer and lasts CLICK_DURATION.
 * @param {object} range
 * @param {number} range.from abs minutes where the button went down
 * @param {number|null} [range.to] abs minutes of the pointer
 * @param {number[]} [range.targets] magnet times in abs minutes
 * @param {number} [range.tolerance] magnet reach in minutes
 * @param {boolean} [range.free] fine grid and no magnets
 * @returns {{start:number, duration:number}}
 */
export function computeNew({ from, to = null, targets = [], tolerance = 0, free = false }) {
    const options = { targets, tolerance, free };
    if (to === null) return { start: snap(from, options, Math.floor), duration: CLICK_DURATION };
    const a = snap(from, options);
    const b = snap(to, options);
    const duration = Math.min(Math.max(Math.abs(b - a), MIN_DURATION), MAX_DURATION);
    return { start: b < a ? a - duration : a, duration };
}

/**
 * Whether a shift starting at this time belongs to a day of the plan (the end may lie after it).
 * @param {number} start abs minutes
 * @param {number} boundaryMinutes daily boundary in minutes after midnight
 * @param {string} planStartDate "YYYY-MM-DD"
 * @param {string} planEndDate "YYYY-MM-DD"
 * @returns {boolean}
 */
export function isInPlan(start, boundaryMinutes, planStartDate, planEndDate) {
    const day = dateKey(logicalDay(fromAbs(start), boundaryMinutes));
    return day >= planStartDate && day <= planEndDate;
}

const pick = ({ start_time, duration }) => ({ start_time, duration });
const same = (a, b) => a.start_time === b.start_time && a.duration === b.duration;

/*
 * The draft of an edit session: what is changed but not saved yet, as
 * {shift id: {before, after}} with values {start_time: "YYYY-MM-DDTHH:MM:SS", duration}.
 * `before` is the saved value the change is based on. The functions never change their input.
 */

/** Draft with one more change; a shift back at its saved value leaves the draft. */
export function setDraft(draft, id, before, after) {
    const next = { ...draft };
    const original = next[id]?.before ?? pick(before);
    if (same(original, after)) delete next[id];
    else next[id] = { before: original, after: pick(after) };
    return next;
}

/** Shift types as the timeline shows them; without a draft the same array. */
export function applyDraft(types, draft) {
    if (!Object.keys(draft).length) return types;
    return types.map(type => {
        if (!type.shifts?.some(shift => draft[shift.id])) return type;
        const shifts = type.shifts.map(shift => {
            const entry = draft[shift.id];
            return entry && same(shift, entry.before) ? { ...shift, ...entry.after } : shift;
        });
        shifts.sort((a, b) => a.start_time.localeCompare(b.start_time));
        return { ...type, shifts };
    });
}

/**
 * Drops entries whose shift someone else changed or deleted.
 * @param {Map<number, {start_time, duration}>} current saved values
 * @returns {{draft: object, dropped: number[]}} the same draft object if nothing was dropped
 */
export function pruneDraft(draft, current) {
    const dropped = Object.keys(draft).map(Number)
        .filter(id => !current.has(id) || !same(current.get(id), draft[id].before));
    if (!dropped.length) return { draft, dropped };
    const next = { ...draft };
    dropped.forEach(id => delete next[id]);
    return { draft: next, dropped };
}
