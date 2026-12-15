// State and behaviour of the timeline view, mixed into the `shiftPlanView` Alpine component
// (see composeView in shift-plan-view.js). The timeline draws the timetable model rotated by
// 90°: time runs to the right over all days in one axis, one row per shift type. It relies on
// the host for `plan`, `timetableModel` (built by timetable-view-state.js), `isTimelineView`,
// `isAdmin` and the shift handlers of the timetable (register, edit, remove, ...).
//
// Rendering lives in templates/partials/timeline-view.html and timeline-shift-popover.html.
import { nowInZone } from './datetime.js';
import { parseBoundaryTime, resolveDayContext } from './timetable-view-layout.js';

const NOW_REFRESH_MS = 60 * 1000;
const SHORT_BAR_MINUTES = 90; // shorter bars show only the fill, names are in the toolbox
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
        timelineDetailId: null, // shift whose toolbox is open
        timelineAnchorKey: null, // drawn box (cellKey) the toolbox hangs at
        timelinePopoverPos: null, // { left, top } in viewport px; null while hidden or not yet measured
        timelineClosedId: null,
        timelineClosedAt: 0,
        timelineNow: null, // { dateKey, offset } of the current minute in the plan's zone
        timelineJumpUntil: 0,
        timelineScrollFrame: 0,

        /** More people than required (never for unlimited shifts). */
        isTimelineOverbooked(shift) {
            return shift.required > 0 && shift.participantsCount > shift.required;
        },

        initTimelineModel() {
            Alpine.effect(() => {
                this.timelineRows = this.isTimelineView ? buildTimelineRows(this.timetableModel) : [];
            });
            // One timer for the page lifetime; it only works while the timeline is shown
            setInterval(() => this.updateTimelineNow(), NOW_REFRESH_MS);
            // The toolbox follows its bar while the page scrolls or resizes
            const follow = () => this.timelineDetailId !== null && this.positionTimelinePopover();
            window.addEventListener('scroll', follow, { passive: true });
            window.addEventListener('resize', follow);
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
            if (!this.isTimelineView || !this.plan?.time_zone) return;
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
            return {
                left: `calc(${shift.segmentTop ?? 0} * ${slot} / 15 + 1px)`,
                width: `max(${slot}, calc(${shift.durationMinutes || 15} * ${slot} / 15) - 2px)`,
                top: `calc(${shift.laneIndex || 0} * var(--timeline-lane-height) + 2px)`
            };
        },

        timelineBarShowsNames(shift) {
            return shift.durationMinutes >= SHORT_BAR_MINUTES;
        },

        timelineBarLabel(shift) {
            const names = shift.participants.map(p => p.name).join(', ');
            return `${shift.typeTitle}, ${shift.displayTime}, ${shift.fillText}${names ? ': ' + names : ''}`;
        },

        /** Short label of a day for the jump buttons, e.g. "Sa., 20.12." */
        timelineDayShort(day) {
            return new Intl.DateTimeFormat(this.$locale() === 'de' ? 'de-DE' : 'en-GB', {
                timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric'
            }).format(day.date);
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
                if (this.timelineDetailId !== null) this.positionTimelinePopover();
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
                this.$refs.timelineNav?.querySelector('[aria-current="true"]')
                    ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
            }
        },

        // Toolbox at the bar (a non-modal popover): the box is looked up in the model, so it follows realtime updates
        get timelineDetailShift() {
            if (this.timelineDetailId === null) return null;
            for (const day of this.timetableModel.days) {
                for (const column of day.columns) {
                    const shift = column.shifts.find(s => s.id === this.timelineDetailId && !s.isContinuation);
                    if (shift) return shift;
                }
            }
            return null;
        },

        openTimelineShift(shift) {
            // A click on the open bar first dismisses the popover (light dismiss); do not reopen it
            if (shift.id === this.timelineClosedId && Date.now() - this.timelineClosedAt < 300) return;
            const popover = document.getElementById('timeline_shift_popover');
            if (!popover) return;
            this.timelineDetailId = shift.id;
            this.timelineAnchorKey = shift.cellKey;
            this.timelinePopoverPos = null; // hidden until measured
            if (!popover.matches(':popover-open')) popover.showPopover();
            this.$nextTick(() => {
                this.positionTimelinePopover();
                popover.focus({ preventScroll: true });
            });
        },

        closeTimelineShift() {
            const popover = document.getElementById('timeline_shift_popover');
            if (popover?.matches(':popover-open')) popover.hidePopover();
            this.timelineDetailId = null;
            this.timelinePopoverPos = null;
        },

        /** Called by the popover's toggle event, also for light dismiss (click outside, Esc). */
        onTimelinePopoverToggle(event) {
            if (event.newState !== 'closed') return;
            this.timelineClosedId = this.timelineDetailId;
            this.timelineClosedAt = Date.now();
            this.timelineDetailId = null;
            this.timelinePopoverPos = null;
        },

        /** Below the bar, above it if there is no room; kept inside the viewport. Closes if the bar scrolled out of view. */
        positionTimelinePopover() {
            const popover = document.getElementById('timeline_shift_popover');
            const scroller = this.$refs.timelineScroll;
            if (!popover || !scroller || this.timelineDetailId === null) return;
            const bar = scroller.querySelector(`[data-cell-key="${this.timelineAnchorKey}"]`);
            if (!bar) return this.closeTimelineShift();
            const barRect = bar.getBoundingClientRect();
            const view = scroller.getBoundingClientRect();
            if (barRect.right < view.left || barRect.left > view.right) return this.closeTimelineShift();

            const margin = 8;
            const gap = 6;
            const width = popover.offsetWidth;
            const height = popover.offsetHeight;
            const viewportWidth = document.documentElement.clientWidth;
            const left = Math.min(Math.max(barRect.left, margin), Math.max(margin, viewportWidth - width - margin));
            let top = barRect.bottom + gap;
            if (top + height > window.innerHeight - margin) {
                const above = barRect.top - gap - height;
                top = above >= margin ? above : Math.max(margin, window.innerHeight - margin - height);
            }
            this.timelinePopoverPos = { left, top };
        },

        /** Actions that open their own dialog close the toolbox first, then run. */
        timelineAction(action, ...args) {
            this.closeTimelineShift();
            action.call(this, ...args);
        }
    };
}
