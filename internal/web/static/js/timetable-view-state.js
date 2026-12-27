// State and behaviour of the timetable view, mixed into the `shiftPlanView` Alpine component
// (see composeView in shift-plan-view.js). It relies on the host for `plan`, `shiftTypes`,
// `filteredShiftTypes`, `isAdmin`, `isTimetableView` and the shift modals.
//
// Rendering lives in templates/partials/timetable-view.html and timetable-shift.html,
// the model in timetable-view-model.js and the pure layout maths in timetable-view-layout.js.
import { buildTimetableModel } from './timetable-view-model.js';
import { formatClock } from './timetable-view-layout.js';
import { addMinutes } from './datetime.js';

const EMPTY_MODEL = Object.freeze({ days: [], allColumns: [], normalizedTypes: [], hasAnyShifts: false });

// Line count of the names on a card, from the duration alone (no DOM measuring). The numbers mirror
// timetable.css: slot height 16 px (12 px compact and up to 768 px), line 15 px, card chrome and the time row 23 px.
const SLOT_PX_WIDE = 16;
const SLOT_PX_NARROW = 12;
const SLOT_PX_PHONE_COMPACT = 8; // phones with the compact switch on (0.5 rem)
const WIDE_SCREEN = '(min-width: 768px)'; // Tailwind md
const NAME_LINE_PX = 15;
const CARD_CHROME_PX = 23;
const HANDOVER_MARK_PX = 6; // room the handover marker takes from a card (see timetable.css)
const COMMENT_MINUTES = 90; // from here a card also shows one line of its comment
const COMMENT_MINUTES_PHONE_COMPACT = 105; // 8 px slots: 90 min leave no room for the comment below one name line
const DENSITY_KEY = 'timetable_density';
const CLICK_ADD_KEY = 'timetable_click_add';

function nameLines(shift, slotPx, commentShown) {
    const height = (shift.durationMinutes || 15) / 15 * slotPx;
    const comment = commentShown ? 1 : 0;
    const marks = (shift.handoverMinutes ? HANDOVER_MARK_PX : 0) + (shift.handoverNextMinutes ? HANDOVER_MARK_PX : 0);
    return Math.max(1, Math.floor((height - CARD_CHROME_PX - marks) / NAME_LINE_PX) - comment);
}

function loadDensity() {
    try {
        return localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'normal';
    } catch (e) {
        return 'normal'; // storage blocked: the setting just does not persist
    }
}

function loadClickAdd() {
    try {
        return localStorage.getItem(CLICK_ADD_KEY) === '1';
    } catch (e) {
        return false; // off by default: a stray click must not open a dialog
    }
}

/** Returns a fresh object per component: state must not be shared between instances. */
export function timetableViewState() {
    return {
        // State
        timetableModel: EMPTY_MODEL, // rebuilt by initTimetableModel whenever its inputs change
        expandedTimetableGaps: {}, // collapsed empty stretches the user opened: { 'dateKey|start-end': true }
        activeDayKey: null,
        scrollTimeout: null,
        timetableClickAdd: loadClickAdd(), // admin: a click into an empty spot creates a shift (off by default)
        addGhost: null, // { key, row, time }: where a click would create a shift (admin, mouse only)
        timetableDensity: loadDensity(), // 'normal' | 'compact' (shorter slots, more per screen)

        /**
         * Keeps `timetableModel` up to date. The model is built once per change instead of
         * once per template expression and scroll event; nothing is built outside the timetable and timeline views.
         */
        initTimetableModel() {
            Alpine.effect(() => {
                if (!this.isTimetableView && !this.isTimelineView && !this.shiftEditOn) return; // the edit mode has day tabs
                // The timeline shows the unsaved times of its edit mode, the timetable the saved ones
                const types = this.isTimelineView ? this.timelineDraftTypes(this.shiftTypes || []) : this.shiftTypes || [];
                const withProgram = this.isTimelineView ? this.timelineProgramVisible : !this.shiftEditOn && this.timetableProgramVisible;
                this.timetableModel = buildTimetableModel({
                    // Shown program times add days and open collapsed empty stretches
                    extraIntervals: withProgram ? this.programIntervals(types.map(t => t.id).filter(id => !this.filterManager.isTypeHidden(id))) : {},
                    // Unselected types disappear. The other filters only dim, so days and times keep their place
                    shiftTypes: types,
                    isTypeHidden: typeId => this.filterManager.isTypeHidden(typeId),
                    isDimmed: shift => !this.filterManager.matchesFilters(shift),
                    highlightMatches: this.filterManager.hasActiveFilters(),
                    plan: this.plan || {},
                    locale: this.$locale(),
                    expandedGaps: this.expandedTimetableGaps
                });
            });
        },

        /** Collapse or expand an empty stretch of a day (the band in the timetable). */
        toggleTimetableGap(key) {
            if (!key) return;
            const next = { ...this.expandedTimetableGaps };
            if (next[key]) {
                delete next[key];
            } else {
                next[key] = true;
            }
            this.expandedTimetableGaps = next;
        },

        /** Weekday only ("Fr."), the label of a day in the time rail (with the event day if switched on). */
        timetableDayWeekday(day) {
            return this.withEventDay(new Intl.DateTimeFormat(this.$locale() === 'de' ? 'de-DE' : 'en-GB', { timeZone: 'UTC', weekday: 'short' }).format(day.date), day.date);
        },

        /** Marker on the seam of a handover: the middle of the top edge of the later card. */
        timetableHandoverStyle(shift) {
            const lanes = Math.max(shift.clusterLanes || shift.laneCount || 1, 1);
            const lane = Math.min(shift.laneIndex || 0, lanes - 1);
            return {
                top: `calc(${shift.segmentTop} * var(--timetable-slot-height) / 15)`,
                left: `${(lane + 0.5) * 100 / lanes}%`
            };
        },

        /** Position of the current-time line within a visible segment. */
        timetableNowStyle(segment) {
            return { top: `calc(${(this.timelineNow.offset - segment.start) / 15} * var(--timetable-slot-height))` };
        },

        /** Click-to-add is a desktop option: the switch is hidden on phones, so a stored "on" must not act there. */
        get clickAddActive() {
            return this.isAdmin && this.timetableClickAdd && window.matchMedia(WIDE_SCREEN).matches;
        },

        toggleTimetableClickAdd() {
            this.timetableClickAdd = !this.timetableClickAdd;
            this.addGhost = null;
            try {
                localStorage.setItem(CLICK_ADD_KEY, this.timetableClickAdd ? '1' : '0');
            } catch (e) { /* not persisted */ }
        },

        /** Switch between normal and compact slot height; remembered in this browser only. */
        toggleTimetableDensity() {
            this.timetableDensity = this.timetableDensity === 'compact' ? 'normal' : 'compact';
            try {
                localStorage.setItem(DENSITY_KEY, this.timetableDensity);
            } catch (e) { /* not persisted */ }
        },

        /**
         * Whether a card prints a line of its comment. The names matter more: on phones in compact mode the
         * line needs a longer card. `phone` is forced for the style variables, which cover both widths.
         */
        shiftShowsComment(shift, phone = window.matchMedia(`(max-width: 767px)`).matches) {
            if (!shift.comment) return false;
            const compactPhone = phone && this.timetableDensity === 'compact';
            return shift.durationMinutes >= (compactPhone ? COMMENT_MINUTES_PHONE_COMPACT : COMMENT_MINUTES);
        },

        getTimetableShiftStyle(shift) {
            if (!shift) return {};
            const compact = this.timetableDensity === 'compact';
            // Sizes follow the CSS variable (rem based), so they scale with the browser font size
            const slot = 'var(--timetable-slot-height)';
            // segmentTop: start relative to the visible segment (empty stretches are collapsed)
            const top = `calc(${Math.max(0, shift.segmentTop ?? shift.startMinutes ?? 0)} * ${slot} / 15)`;
            const height = `max(${slot}, calc(${shift.durationMinutes || 15} * ${slot} / 15))`;
            const laneCount = Math.max(shift.clusterLanes || shift.laneCount || 1, 1);
            const laneIndex = Math.min(shift.laneIndex || 0, laneCount - 1);
            const widthPercent = 100 / laneCount;
            const leftPercent = widthPercent * laneIndex;
            const horizontalPadding = laneCount > 1 ? 6 : 4;

            return {
                top,
                height,
                // The first lane leaves room for the program lines (--program-inset of the column)
                left: laneIndex ? `calc(${leftPercent}% + 2px)` : 'calc(var(--program-inset, 0px) + 2px)',
                width: laneIndex
                    ? `calc(${widthPercent}% - ${horizontalPadding}px)`
                    : `calc(${widthPercent}% - ${horizontalPadding}px - var(--program-inset, 0px))`,
                '--names-wide': nameLines(shift, compact ? SLOT_PX_NARROW : SLOT_PX_WIDE, this.shiftShowsComment(shift, false)),
                '--names-narrow': nameLines(shift, compact ? SLOT_PX_PHONE_COMPACT : SLOT_PX_NARROW, this.shiftShowsComment(shift, true))
            };
        },

        /**
         * Height in px of everything that sticks to the top of the viewport above the day sections: the plan toolbar
         * plus the table head (day tabs, type headers), measured. The PAGE scrolls vertically, not the table.
         */
        timetableStickyTop() {
            const toolbar = this.$refs.planToolbar?.offsetHeight || 0;
            const head = this.$refs.timetableContainer?.querySelector('.timetable-head')?.offsetHeight || 0;
            return toolbar + head;
        },

        /** The type headers sit outside the sideways scroller (the body); they follow its scroll position. */
        syncTimetableHead() {
            const body = this.$refs.timetableBody;
            const headers = this.$refs.timetableTypeHeaders;
            if (body && headers) headers.style.transform = `translateX(${-body.scrollLeft}px)`;
        },

        // Scroll the page to a specific day in the timetable
        scrollToDay(dateKey) {
            const container = this.$refs.timetableContainer;
            const daySection = dateKey && container?.querySelector(`[data-day-key="${dateKey}"]`);
            if (!daySection) return;

            // Current page scroll + distance of the day from the viewport top - sticky bars
            const top = window.scrollY + daySection.getBoundingClientRect().top - this.timetableStickyTop();
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });

            // Update active day immediately for better UX
            this.activeDayKey = dateKey;
        },

        // Day tabs (partials/day-tabs.html) are shared by the timetable and the timeline. Defined once here,
        // because both states are merged into one Alpine object and a second definition would overwrite this one.
        /** True for the day the current view (timetable or timeline) shows as active. */
        isActiveDay(dateKey) {
            const active = this.shiftEditOn ? this.shiftEditDayKey : this.isTimelineView ? this.timelineActiveDayKey : this.activeDayKey;
            return active === dateKey;
        },

        /** Scrolls the current view (timetable or timeline) to a day. */
        goToDay(dateKey) {
            if (this.shiftEditOn) {
                this.goToShiftEditDay(dateKey);
            } else if (this.isTimelineView) {
                this.scrollToTimelineDay(dateKey);
            } else {
                this.scrollToDay(dateKey);
            }
        },

        // Handle scroll events to update active day
        handleTimetableScroll() {
            // Debounce scroll handling
            if (this.scrollTimeout) {
                clearTimeout(this.scrollTimeout);
            }

            this.scrollTimeout = setTimeout(() => {
                this.updateActiveDay();
            }, 100);
        },

        // Update which day is currently visible based on scroll position
        updateActiveDay() {
            const container = this.$refs.timetableContainer;
            const days = this.timetableModel.days;
            if (!container || days.length === 0) return;

            // Visible part of the page below the sticky bars, in viewport coordinates
            const viewportTop = this.timetableStickyTop() + 20; // Small offset for better UX
            const viewportBottom = window.innerHeight;

            // The day with the largest visible area wins; fall back to the first day
            let activeDay = days[0].dateKey;
            let maxVisibleArea = 0;
            days.forEach(day => {
                const daySection = container.querySelector(`[data-day-key="${day.dateKey}"]`);
                if (!daySection) return;

                const rect = daySection.getBoundingClientRect();
                const dayTop = rect.top;
                const dayBottom = rect.bottom;
                const visibleArea = Math.max(0, Math.min(viewportBottom, dayBottom) - Math.max(viewportTop, dayTop));
                if (visibleArea > maxVisibleArea) {
                    maxVisibleArea = visibleArea;
                    activeDay = day.dateKey;
                }
            });

            if (this.activeDayKey !== activeDay) {
                this.activeDayKey = activeDay;
            }
        },

        /**
         * Scrolls the day buttons sideways (not the page) so the active one is fully visible. Used as x-effect of the
         * buttons: reading the active day below makes it run again whenever the active day changes, and on load.
         */
        revealActiveDay() {
            const active = this.shiftEditOn ? this.shiftEditDayKey : this.isTimelineView ? this.timelineActiveDayKey : this.activeDayKey;
            const days = this.timetableModel.days.length;
            this.$nextTick(() => {
                const nav = this.$refs.dayTabs;
                const button = days > 0 && active ? nav?.querySelector('[aria-current="true"]') : null;
                if (!button) return;
                const navBox = nav.getBoundingClientRect();
                const box = button.getBoundingClientRect();
                if (box.left < navBox.left) nav.scrollLeft -= navBox.left - box.left;
                else if (box.right > navBox.right) nav.scrollLeft += box.right - navBox.right;
            });
        },

        // Initialize active day when timetable is shown
        initTimetableActiveDay() {
            this.updateTimelineNow(); // the current-time line (state shared with the timeline)
            this.$nextTick(() => {
                const days = this.timetableModel.days;
                if (days.length === 0) return;
                // Start with the first day, then follow the scroll position
                this.activeDayKey = days[0].dateKey;
                this.scrollTimetableToNow();
                setTimeout(() => this.updateActiveDay(), 100);
            });
        },

        /**
         * While the event is on, the page starts at the current time (a quarter of the free screen below the sticky bars)
         * instead of at the start of the first day. Only from the top of the page, so it never fights the user.
         */
        scrollTimetableToNow() {
            if (window.scrollY > 0) return;
            const now = this.$refs.timetableContainer?.querySelector('.timetable-columns .timetable-now');
            if (!now) return;
            const sticky = this.timetableStickyTop();
            const top = now.getBoundingClientRect().top - sticky - (window.innerHeight - sticky) * 0.25;
            if (top > 0) window.scrollTo({ top, behavior: 'auto' });
        },

        /**
         * Admin: a click into an empty spot of a column creates a shift of that type at that time
         * (snapped to 15 minutes). Clicks on cards never get here (they are children of the body).
         */
        addShiftAtClick(event, day, segment, column) {
            if (!this.clickAddActive || event.target !== event.currentTarget) return;
            this.addShiftAt(day, column.typeId, this.slotOffsetAt(event, segment));
        },

        /** Minutes after the day boundary of the slot under the pointer, within the segment. */
        slotOffsetAt(event, segment) {
            const rect = event.currentTarget.getBoundingClientRect();
            const row = Math.floor((event.clientY - rect.top) / (rect.height / segment.slotCount));
            return segment.start + Math.min(Math.max(0, row), segment.slotCount - 1) * 15;
        },

        /** Shows the frame for a click into an empty spot; not over cards, not for touch. */
        moveAddGhost(event, day, segment, column) {
            if (!this.clickAddActive || event.pointerType !== 'mouse' || event.target !== event.currentTarget) {
                this.addGhost = null;
                return;
            }
            const offset = this.slotOffsetAt(event, segment);
            const time = formatClock(offset, this.timetableModel.meta.boundaryMinutes);
            const key = `${day.dateKey}|${segment.key}|${column.typeId}`;
            if (this.addGhost?.key === key && this.addGhost.time === time) return;
            this.addGhost = { key, row: (offset - segment.start) / 15, time };
        },

        /** Admin: new shift of a type; `offset` is in minutes after the day boundary (default: first hour of the day). */
        addShiftAt(day, typeId, offset = 0) {
            const type = this.shiftTypes.find(t => t.id === typeId);
            if (!type) return;
            const start = addMinutes(day.date, this.timetableModel.meta.boundaryMinutes + offset);
            this.openShiftModal(null, type, false, start);
        },

        // The model holds copies of the shifts; actions work on the originals and need their type
        findShiftAndType(shiftId) {
            for (const type of this.shiftTypes) {
                const shift = type.shifts?.find(s => s.id === shiftId);
                if (shift) return { shift, type };
            }
            return null;
        },

        handleTimetableRegister(shift) {
            const found = this.findShiftAndType(shift?.id);
            if (found) this.openJoinModal(found.shift);
        },

        handleTimetableShiftEdit(shift) {
            const found = this.findShiftAndType(shift?.id);
            if (found) this.openShiftModal(found.shift, found.type, false);
        },

        handleTimetableShiftDuplicate(shift) {
            const found = this.findShiftAndType(shift?.id);
            if (found) this.openShiftModal(found.shift, found.type, true);
        },

        handleTimetableShiftDelete(shift) {
            const found = this.findShiftAndType(shift?.id);
            if (found) this.openDeleteShiftModal(found.shift, found.type);
        },

        handleTimetableShiftActivity(shift) {
            const found = this.findShiftAndType(shift?.id);
            if (found) this.openShiftActivity(found.shift, found.type);
        },

        handleTimetableShiftToggleLock(shift) {
            const found = this.findShiftAndType(shift?.id);
            if (!found) return;
            if (found.shift.is_locked) {
                this.unlockShift(found.shift, found.type);
            } else {
                this.lockShift(found.shift, found.type);
            }
        },

        handleTimetableParticipantRemove(shift, participant, event) {
            if (!shift || !participant) return;
            event.stopPropagation();
            const found = this.findShiftAndType(shift.id);
            if (!found) return;
            if (found.shift.is_locked && !this.isAdmin) return;
            this.openRemoveModal(found.shift, participant);
        }
    };
}
