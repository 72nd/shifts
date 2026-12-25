// State and behaviour of the timeline view, mixed into the `shiftPlanView` Alpine component
// (see composeView in shift-plan-view.js). The timeline draws the timetable model rotated by
// 90°: time runs to the right over all days in one axis, one row per shift type. It relies on
// the host for `plan`, `timetableModel` (built by timetable-view-state.js), `isTimelineView`,
// `isAdmin` and the shift handlers of the timetable (register, edit, remove, ...).
//
// Rendering lives in templates/partials/timeline-view.html (the popover is shared, see shift-popover-state.js).
import { nowInZone } from './datetime.js';
import { parseBoundaryTime, resolveDayContext } from './timetable-view-layout.js';
import {
    ZOOM_LEVELS, ZOOM_DEFAULT, OVERVIEW_ZOOM, NARROW_BAR_REM, NAMES_BAR_REM, TIME_BAR_REM, START_BAR_REM,
    sanitizeZoom, stepZoom, zoomPercent, barWidthRem, anchoredScrollLeft
} from './timeline-zoom.js';

const PROGRAM_TITLE_REM = 2.5; // narrower program lines have no title
const NOW_REFRESH_MS = 60 * 1000;
const ZOOM_KEY = 'timeline_zoom';
const OVERVIEW_KEY = 'timeline_overview'; // phones: '1' while the overview is on
const WHEEL_STEP_DELTA = 120; // wheel distance of one zoom level
const MAJOR_HOURS = 6; // stronger grid line every 6 hours
const WIDE_SCREEN = '(min-width: 768px)'; // zoom is a desktop feature (Tailwind md)
const DAY_SWITCH_SHARE = 0.25; // the day under the left quarter of the viewport counts as the active one
const JUMP_LOCK_MS = 700; // scroll events of a smooth jump must not flip the active day on the way

/**
 * Rows of the timeline: the shift types that have shifts or drawn program lines, each with the number
 * of lanes (overlapping shifts of one type) needed on its busiest day. A row has one height on all days.
 */
export function buildTimelineRows(model, programLines = new Map()) {
    return (model.normalizedTypes || []).map((type, index) => {
        let lanes = 1;
        let hasShifts = false;
        model.days.forEach(day => {
            const column = day.columns[index];
            if (!column?.hasShifts) return;
            hasShifts = true;
            lanes = Math.max(lanes, column.shifts[0]?.laneCount || 1);
        });
        const hasHandover = model.days.some(day => day.columns[index]?.shifts.some(s => s.handoverMinutes));
        return { ...type, index, lanes, hasShifts, hasHandover };
    }).filter(row => row.hasShifts || programLines.has(row.id));
}

function loadZoom() {
    try {
        return sanitizeZoom(localStorage.getItem(ZOOM_KEY));
    } catch (e) {
        return ZOOM_DEFAULT; // storage blocked: the zoom just does not persist
    }
}

function loadOverview() {
    try {
        return localStorage.getItem(OVERVIEW_KEY) === '1';
    } catch (e) {
        return false;
    }
}

/** Returns a fresh object per component: state must not be shared between instances. */
export function timelineViewState() {
    return {
        timelineRows: [], // see buildTimelineRows, rebuilt with the timetable model
        timelineActiveDayKey: null,
        timelineNow: null, // { dateKey, offset } of the current minute in the plan's zone
        timelineJumpUntil: 0,
        timelineScrollFrame: 0,
        timelineZoom: loadZoom(), // rem per hour, one of ZOOM_LEVELS
        timelineOverview: loadOverview(), // phones: two steps, overview (OVERVIEW_ZOOM) or detail (ZOOM_DEFAULT)
        timelineZoomNotice: '', // live region text for screen readers
        timelineWheelDelta: 0,
        timelineMarkId: null, // shift under the pointer or focus; its time range is marked in the ruler

        initTimelineModel() {
            Alpine.effect(() => {
                const lines = this.timelineProgramVisible ? this.programLines : undefined;
                this.timelineRows = this.isTimelineView ? buildTimelineRows(this.timetableModel, lines) : [];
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
                const head = this.timelineDayHead(start.dateKey);
                if (head) scroller.scrollLeft = head.offsetLeft;
                this.scrollTimelineToNow(scroller);
                this.syncTimelineHead();
            });
        },

        /** While the event is on, start one hour before the current time instead of at the start of the day. */
        scrollTimelineToNow(scroller) {
            const now = scroller.querySelector('.timeline-now');
            if (!now) return;
            const hour = this.timelineScale * parseFloat(getComputedStyle(document.documentElement).fontSize);
            const x = now.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft;
            scroller.scrollLeft = Math.max(0, x - hour);
        },

        /**
         * The day header of a day. The hour ruler (.timeline-head) sits outside the sideways scroller so that it can stick
         * below the toolbar while the PAGE scrolls vertically; its offsets are the same as in the scroller.
         */
        timelineDayHead(dateKey) {
            return this.$refs.timelineHead?.querySelector(`[data-day-key="${dateKey}"]`);
        },

        /** The ruler follows the scroll position of the rows (it is a scroller of its own, but not for the user). */
        syncTimelineHead() {
            const scroller = this.$refs.timelineScroll;
            const ruler = this.$refs.timelineHead;
            if (scroller && ruler) ruler.scrollLeft = scroller.scrollLeft;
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

        /**
         * Width in slots; the first full hour sets the grid lines of the segment, and the first clock hour
         * divisible by 6 (00, 06, 12, 18) the stronger lines (one every 24 slots).
         */
        timelineSegmentStyle(segment) {
            if (segment.kind !== 'visible') return {};
            const firstHour = segment.slots.findIndex(slot => slot.isHour);
            if (firstHour < 0) return { '--slots': segment.slotCount, '--hour-offset': 0, '--major-offset': 0 };
            const clockHour = parseInt(segment.slots[firstHour].label, 10);
            const major = (firstHour + ((MAJOR_HOURS - clockHour % MAJOR_HOURS) % MAJOR_HOURS) * 4) % (MAJOR_HOURS * 4);
            return { '--slots': segment.slotCount, '--hour-offset': firstHour, '--major-offset': major };
        },

        /** Hour label at 00, 06, 12 or 18: drawn stronger in the ruler, like its grid line. */
        timelineSlotIsMajor(slot) {
            return slot.isHour && parseInt(slot.label, 10) % MAJOR_HOURS === 0;
        },

        /** Boxes of the marked shift (hover, focus or open popover) in a segment, for the band in the ruler. */
        timelineMarkBoxes(segment) {
            const id = this.timelineMarkId ?? this.shiftPopoverId;
            if (id === null || id === undefined || segment.kind !== 'visible') return [];
            const boxes = [];
            (segment.columns || []).forEach(column => (column?.shifts || []).forEach(shift => {
                if (shift.id === id) boxes.push(shift);
            }));
            return boxes;
        },

        /** Program lines of a row that start in a segment. */
        timelineProgramParts(row, day, segment) {
            if (segment.kind !== 'visible') return [];
            return (this.programLines.get(row.id)?.get(day.dateKey) ?? [])
                .filter(part => part.start >= segment.start && part.start < segment.end);
        },

        /** A few letters say nothing: short lines stay bare, their popover names them. */
        timelineProgramShowsTitle(part) {
            return barWidthRem(part.end - part.start, this.timelineScale) >= PROGRAM_TITLE_REM;
        },

        timelineProgramStyle(part, segment) {
            const slot = 'var(--timeline-slot-width)';
            const gapLeft = part.isContinuation ? 0 : 1;
            const gapRight = part.continues ? 0 : 1;
            return {
                left: `calc(${part.start - segment.start} * ${slot} / 15 + ${gapLeft}px)`,
                width: `max(0.75rem, calc(${part.end - part.start} * ${slot} / 15) - ${gapLeft + gapRight}px)`
            };
        },

        timelineProgramLabel(part) {
            const items = part.ids.map(id => this.programById(id)).filter(Boolean);
            if (!items.length) return '';
            if (items.length === 1) {
                return this.$t('shift_plans.view.program_line_label', { time: this.programTime(items[0]), title: this.programTitle(items[0]) });
            }
            return this.$t('shift_plans.view.program_group_label', { count: items.length, titles: items.map(i => this.programTitle(i)).join(', ') });
        },

        /** The marked program line, if it lies in this segment of this day. */
        timelineProgramMarks(day, segment) {
            const mark = this.timelineProgramMark;
            if (!mark || mark.day !== day.dateKey || segment.kind !== 'visible' || mark.start < segment.start || mark.start >= segment.end) return [];
            return [mark];
        },

        timelineProgramMarkStyle(mark, segment) {
            const slot = 'var(--timeline-slot-width)';
            return {
                left: `calc(${mark.start - segment.start} * ${slot} / 15)`,
                width: `max(${slot}, calc(${mark.end - mark.start} * ${slot} / 15))`
            };
        },

        timelineMarkStyle(shift) {
            const slot = 'var(--timeline-slot-width)';
            return {
                left: `calc(${shift.segmentTop ?? 0} * ${slot} / 15)`,
                // the real time range, also where the bar is cut for a handover
                width: `max(${slot}, calc(${(shift.durationMinutes || 15) + (shift.handoverNextMinutes || 0)} * ${slot} / 15))`
            };
        },

        timelineBarStyle(shift) {
            const slot = 'var(--timeline-slot-width)';
            // The two parts of a shift over midnight meet without a gap and cover the day separator
            const gapLeft = shift.isContinuation ? 0 : 1;
            const gapRight = shift.overflowMinutes > 0 ? 0 : 1;
            return {
                left: `calc(${shift.segmentTop ?? 0} * ${slot} / 15 + ${gapLeft}px)`,
                width: `max(max(${slot}, 0.75rem), calc(${shift.durationMinutes || 15} * ${slot} / 15) - ${gapLeft + gapRight}px)`,
                top: `calc(${shift.laneIndex || 0} * var(--timeline-lane-height) + 2px)`
            };
        },

        /** Marker above the seam of a handover, at the start of the later bar. */
        timelineHandoverStyle(shift) {
            return {
                left: `calc(${shift.segmentTop} * var(--timeline-slot-width) / 15)`,
                top: `calc(${shift.laneIndex || 0} * var(--timeline-lane-height))`
            };
        },

        /** Rem per hour in effect: phones have two steps (overview, detail), larger screens the zoom levels. */
        get timelineScale() {
            if (window.matchMedia(WIDE_SCREEN).matches) return this.timelineZoom;
            return this.timelineOverview ? OVERVIEW_ZOOM : ZOOM_DEFAULT;
        },

        get timelineZoomAtMin() {
            return this.timelineZoom <= ZOOM_LEVELS[0];
        },

        get timelineZoomAtMax() {
            return this.timelineZoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
        },

        get timelineZoomChanged() {
            return this.timelineZoom !== ZOOM_DEFAULT;
        },

        get timelineZoomPercent() {
            return zoomPercent(this.timelineZoom);
        },

        /** Scale for timetable.css, which derives the slot width from it. */
        timelineZoomStyle() {
            return { '--timeline-zoom': this.timelineScale };
        },

        /** Narrow bars (under ~3 rem) show the count as a stacked fraction, the rest as a pill. */
        timelineBarIsNarrow(shift) {
            return barWidthRem(shift.durationMinutes, this.timelineScale) < NARROW_BAR_REM;
        },

        timelineBarShowsNames(shift) {
            return shift.isMain && barWidthRem(shift.durationMinutes, this.timelineScale) >= NAMES_BAR_REM;
        },

        /** Short bars have no room for the range: the start time goes on a second line. */
        timelineBarShowsStart(shift) {
            return shift.isMain && barWidthRem(shift.durationMinutes, this.timelineScale) < START_BAR_REM;
        },

        timelineBarShowsTime(shift) {
            return shift.isMain && barWidthRem(shift.durationMinutes, this.timelineScale) >= TIME_BAR_REM;
        },

        /** Change the zoom (a level value from stepZoom/reset) and keep the viewed time in place. */
        setTimelineZoom(zoom, anchorClientX = null) {
            zoom = sanitizeZoom(zoom);
            if (zoom === this.timelineZoom) return;
            this.changeTimelineScale(() => {
                this.timelineZoom = zoom;
                try {
                    localStorage.setItem(ZOOM_KEY, String(zoom));
                } catch (e) { /* not persisted */ }
                return this.$t('shift_plans.view.timeline_zoom_level', { percent: zoomPercent(zoom) });
            }, anchorClientX);
        },

        /** Phones: switch between overview and detail. */
        toggleTimelineOverview() {
            this.changeTimelineScale(() => {
                this.timelineOverview = !this.timelineOverview;
                try {
                    localStorage.setItem(OVERVIEW_KEY, this.timelineOverview ? '1' : '0');
                } catch (e) { /* not persisted */ }
                return this.$t(this.timelineOverview ? 'shift_plans.view.timeline_overview_active' : 'shift_plans.view.timeline_detail_active');
            });
        },

        /** Runs `apply` (changes the scale, returns the notice for screen readers) and keeps the time under the anchor in place. */
        changeTimelineScale(apply, anchorClientX = null) {
            const scroller = this.$refs.timelineScroll;
            const anchor = scroller ? this.timelineZoomAnchor(scroller, anchorClientX) : null;
            this.timelineZoomNotice = apply();
            if (!anchor) return;
            this.timelineJumpUntil = Date.now() + JUMP_LOCK_MS; // the active day tab must not flicker
            this.$nextTick(() => {
                const head = this.timelineDayHead(anchor.dayKey);
                if (head) scroller.scrollLeft = anchoredScrollLeft(head.offsetLeft, head.offsetWidth, anchor.fraction, anchor.x);
                this.syncTimelineHead();
                if (this.shiftPopoverId !== null) this.positionShiftPopover();
                if (this.programPopoverKey !== null) this.positionProgramPopover();
            });
        },

        /** Overview: only every second hour is labelled, the labels need two hours of room. */
        timelineSlotLabelShown(slot) {
            return slot.isHour && (this.timelineScale > OVERVIEW_ZOOM || parseInt(slot.label, 10) % 2 === 0);
        },

        zoomTimeline(direction, anchorClientX = null) {
            this.setTimelineZoom(stepZoom(this.timelineZoom, direction), anchorClientX);
        },

        resetTimelineZoom() {
            this.setTimelineZoom(ZOOM_DEFAULT);
        },

        /** The point that stays put: the pointer, else the now line, else the middle of the viewport. */
        timelineZoomAnchor(scroller, clientX) {
            const box = scroller.getBoundingClientRect();
            let x = clientX === null ? null : clientX - box.left;
            if (x === null) {
                const now = scroller.querySelector('.timeline-now');
                const nowX = now ? now.getBoundingClientRect().left - box.left : null;
                x = nowX !== null && nowX >= 0 && nowX <= box.width ? nowX : box.width / 2;
            }
            const point = scroller.scrollLeft + x;
            let head = null;
            this.$refs.timelineHead?.querySelectorAll('.timeline-head-day').forEach(el => {
                if (el.offsetLeft <= point) head = el;
            });
            if (!head) return null;
            return { dayKey: head.dataset.dayKey, fraction: (point - head.offsetLeft) / head.offsetWidth, x };
        },

        /** Ctrl/Cmd + wheel (macOS pinch included) zooms one level per ~120 of wheel distance. */
        handleTimelineWheel(event) {
            if (!(event.ctrlKey || event.metaKey) || !window.matchMedia(WIDE_SCREEN).matches) return;
            event.preventDefault();
            this.timelineWheelDelta += event.deltaY;
            if (Math.abs(this.timelineWheelDelta) < WHEEL_STEP_DELTA) return;
            this.zoomTimeline(this.timelineWheelDelta < 0 ? 1 : -1, event.clientX);
            this.timelineWheelDelta = 0;
        },

        /** + / - / 0 while the focus is inside the timeline. */
        handleTimelineKey(event) {
            if (event.ctrlKey || event.metaKey || event.altKey || !window.matchMedia(WIDE_SCREEN).matches) return;
            if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
            if (event.key === '+' || event.key === '=') this.zoomTimeline(1);
            else if (event.key === '-') this.zoomTimeline(-1);
            else if (event.key === '0') this.resetTimelineZoom();
        },

        /** The label of a day in two parts for the day tabs: date and (plan option) event day, e.g. "Fri 25/06" and "Day 1". */
        timelineDayParts(day) {
            return {
                date: new Intl.DateTimeFormat(this.$locale() === 'de' ? 'de-DE' : 'en-GB', {
                    timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric'
                }).format(day.date),
                eventDay: this.eventDayLabel(day.date)
            };
        },

        /** Short label of a day for the jump buttons, e.g. "Sa., 20.12." */
        timelineDayShort(day) {
            return this.withEventDay(new Intl.DateTimeFormat(this.$locale() === 'de' ? 'de-DE' : 'en-GB', {
                timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric'
            }).format(day.date), day.date);
        },

        scrollToTimelineDay(dateKey) {
            const scroller = this.$refs.timelineScroll;
            const head = this.timelineDayHead(dateKey);
            if (!scroller || !head) return;
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this.timelineJumpUntil = Date.now() + JUMP_LOCK_MS;
            this.timelineActiveDayKey = dateKey;
            scroller.scrollTo({ left: head.offsetLeft, behavior: reduceMotion ? 'auto' : 'smooth' });
        },

        handleTimelineScroll() {
            this.syncTimelineHead();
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
                const head = this.timelineDayHead(day.dateKey);
                if (head && head.offsetLeft <= edge) active = day.dateKey;
            });
            if (active !== this.timelineActiveDayKey) {
                this.timelineActiveDayKey = active;
            }
        }
    };
}
