// State and behaviour of the timeline view, mixed into the `shiftPlanView` Alpine component
// (see composeView in shift-plan-view.js). The timeline draws the timetable model rotated by
// 90°: time runs to the right over all days in one axis, one row per shift type. It relies on
// the host for `plan`, `timetableModel` (built by timetable-view-state.js), `isTimelineView`,
// `isAdmin` and the shift handlers of the timetable (register, edit, remove, ...).
//
// Rendering lives in templates/partials/timeline-view.html (the popover is shared, see shift-popover-state.js).
import { nowInZone } from './datetime.js';
import { parseBoundaryTime, resolveDayContext } from './timetable-view-layout.js';

const NOW_REFRESH_MS = 60 * 1000;
const SHORT_BAR_MINUTES = 90; // shorter bars show only the fill, names are in the popover
const DAY_SWITCH_SHARE = 0.25; // the day under the left quarter of the viewport counts as the active one
const JUMP_LOCK_MS = 700; // scroll events of a smooth jump must not flip the active day on the way

/**
 * Rows of the timeline: the shift types that have shifts, each with the number of lanes
 * (overlapping shifts of one type) needed on its busiest day. A row has one height on all days.
 */
export function buildTimelineRows(model) {
    return (model.normalizedTypes || []).map((type, index) => {
        let lanes = 1;
        let hasShifts = false;
        model.days.forEach(day => {
            const column = day.columns[index];
            if (!column?.hasShifts) return;
            hasShifts = true;
            lanes = Math.max(lanes, column.shifts[0]?.laneCount || 1);
        });
        return { ...type, index, lanes, hasShifts };
    }).filter(row => row.hasShifts);
}

/** Returns a fresh object per component: state must not be shared between instances. */
export function timelineViewState() {
    return {
        timelineRows: [], // see buildTimelineRows, rebuilt with the timetable model
        timelineActiveDayKey: null,
        timelineNow: null, // { dateKey, offset } of the current minute in the plan's zone
        timelineJumpUntil: 0,
        timelineScrollFrame: 0,

        initTimelineModel() {
            Alpine.effect(() => {
                this.timelineRows = this.isTimelineView ? buildTimelineRows(this.timetableModel) : [];
            });
            // One timer for the page lifetime; it only works while the timeline is shown
            setInterval(() => this.updateTimelineNow(), NOW_REFRESH_MS);
        },

        /** Called when the timeline is drawn: scroll to today (or the first day) and find the active day. */
        initTimeline() {
            this.updateTimelineNow();
            this.$nextTick(() => {
                const days = this.timetableModel.days;
                if (days.length === 0) return;
                const start = days.find(day => day.dateKey === this.timelineNow?.dateKey) || days[0];
                this.timelineActiveDayKey = start.dateKey;
                const scroller = this.$refs.timelineScroll;
                const head = scroller?.querySelector(`[data-day-key="${start.dateKey}"]`);
                if (head) scroller.scrollLeft = head.offsetLeft;
            });
        },

        /** "Now" as day key and minutes after the day boundary; null outside the plan's zone data. */
        updateTimelineNow() {
            if ((!this.isTimelineView && !this.isTimetableView) || !this.plan?.time_zone) return; // shared with the timetable
            const now = nowInZone(this.plan.time_zone);
            if (!now) return;
            const boundary = parseBoundaryTime(this.plan.day_boundary_time || '00:00');
            const { dateKey, offsetMinutes } = resolveDayContext(now, boundary);
            this.timelineNow = { dateKey, offset: offsetMinutes };
        },

        /** True for the visible segment of a day that contains the current time. */
        isTimelineNow(day, segment) {
            const now = this.timelineNow;
            return Boolean(now && segment.kind === 'visible' && day.dateKey === now.dateKey
                && now.offset >= segment.start && now.offset < segment.end);
        },

        timelineNowStyle(segment) {
            return { left: `calc(${(this.timelineNow.offset - segment.start) / 15} * var(--timeline-slot-width))` };
        },

        /** Fixed width of a day, so a long date label can never make the header wider than its rows. */
        timelineDayStyle(day) {
            return { width: `calc(${day.visibleSlots} * var(--timeline-slot-width) + ${day.gapCount} * var(--timeline-gap-width))` };
        },

        /** Width in slots; the first full hour sets the grid lines of the segment. */
        timelineSegmentStyle(segment) {
            if (segment.kind !== 'visible') return {};
            const firstHour = segment.slots.findIndex(slot => slot.isHour);
            return { '--slots': segment.slotCount, '--hour-offset': Math.max(firstHour, 0) };
        },

        timelineBarStyle(shift) {
            const slot = 'var(--timeline-slot-width)';
            // The two parts of a shift over midnight meet without a gap and cover the day separator
            const gapLeft = shift.isContinuation ? 0 : 1;
            const gapRight = shift.overflowMinutes > 0 ? 0 : 1;
            return {
                left: `calc(${shift.segmentTop ?? 0} * ${slot} / 15 + ${gapLeft}px)`,
                width: `max(${slot}, calc(${shift.durationMinutes || 15} * ${slot} / 15) - ${gapLeft + gapRight}px)`,
                top: `calc(${shift.laneIndex || 0} * var(--timeline-lane-height) + 2px)`
            };
        },

        timelineBarShowsNames(shift) {
            return !shift.isContinuation && shift.durationMinutes >= SHORT_BAR_MINUTES;
        },

        /** Short label of a day for the jump buttons, e.g. "Sa., 20.12." */
        timelineDayShort(day) {
            return this.withEventDay(new Intl.DateTimeFormat(this.$locale() === 'de' ? 'de-DE' : 'en-GB', {
                timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric'
            }).format(day.date), day.date);
        },

        scrollToTimelineDay(dateKey) {
            const scroller = this.$refs.timelineScroll;
            const head = scroller?.querySelector(`[data-day-key="${dateKey}"]`);
            if (!head) return;
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this.timelineJumpUntil = Date.now() + JUMP_LOCK_MS;
            this.timelineActiveDayKey = dateKey;
            scroller.scrollTo({ left: head.offsetLeft, behavior: reduceMotion ? 'auto' : 'smooth' });
        },

        handleTimelineScroll() {
            if (this.timelineScrollFrame) return;
            this.timelineScrollFrame = requestAnimationFrame(() => {
                this.timelineScrollFrame = 0;
                this.updateTimelineActiveDay();
            });
        },

        updateTimelineActiveDay() {
            const scroller = this.$refs.timelineScroll;
            const days = this.timetableModel.days;
            if (!scroller || days.length === 0 || Date.now() < this.timelineJumpUntil) return;
            const edge = scroller.scrollLeft + scroller.clientWidth * DAY_SWITCH_SHARE;
            let active = days[0].dateKey;
            days.forEach(day => {
                const head = scroller.querySelector(`[data-day-key="${day.dateKey}"]`);
                if (head && head.offsetLeft <= edge) active = day.dateKey;
            });
            if (active !== this.timelineActiveDayKey) {
                this.timelineActiveDayKey = active;
                // Keep the active button visible in the (scrollable) jump bar
                this.$refs.dayTabs?.querySelector('[aria-current="true"]')
                    ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
            }
        }
    };
}
