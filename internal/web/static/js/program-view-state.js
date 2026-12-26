// Program items in the plan view, mixed into the `shiftPlanView` Alpine component (see composeView in
// shift-plan-view.js): loading, the program at the shift rows of the lists, the program lines of the timeline and
// timetable with their popover, the program rows and detail view of the shift popover, and the admin actions. It relies on the host for `plan`,
// `shiftTypes`, `planToken`, `isAdmin`, `adminToken`, `shiftModal`, the timeline and the shift popover.
//
// Rendering lives in templates/partials/program-popover.html, shift-row.html, timeline-view.html and
// timetable-view.html.
import { parseDateTime, addMinutes, logicalDay, daysBetween, formatDate, formatTime } from './datetime.js';
import { parseBoundaryTime } from './timetable-view-layout.js';
import { safeLinkUrl } from './timetable-view-model.js';
import { itemsForShift, itemsByShift, timelineProgram, formatDuration } from './program.js';
import { itemTitle, itemIssues, addShiftFor } from './program-modal.js';
import { popoverPosition, anchorOutOfView } from './popover-position.js';

const POPOVER_ID = 'program_popover';
const HIDDEN_KEY = 'timeline_program'; // '0' while the program is hidden
const TIMETABLE_KEY = 'timetable_program'; // '1' while the program is shown: off by default
const PHONE_QUERY = '(max-width: 767px)'; // Tailwind md; phones only show the lines of the timetable
const ROWS_MAX = 5; // more than this: one row less and a "+n more" button
const REOPEN_GUARD_MS = 300;
const LIST_KEY_PREFIX = 'shift:'; // popover keys of the list views
const NO_ITEMS = Object.freeze([]);

function loadShown() {
    try {
        return localStorage.getItem(HIDDEN_KEY) !== '0';
    } catch (e) {
        return true;
    }
}

function loadTimetableShown() {
    try {
        return localStorage.getItem(TIMETABLE_KEY) === '1';
    } catch (e) {
        return false;
    }
}

/** Returns a fresh object per component: state must not be shared between instances. */
export function programViewState() {
    return {
        programItems: [],
        programLoaded: false,
        programLines: new Map(), // see timelineProgram
        programByShift: new Map(), // see itemsByShift
        timelineProgramShown: loadShown(),
        timelineProgramMark: null, // part under the pointer or focus, marked in the ruler
        timetableProgramShown: loadTimetableShown(),
        timetableProgramNotice: '', // read out by screen readers after switching

        // Popover of a program line: the items of the line, or one of them
        programPopoverKey: null, // line (part key) the popover hangs at
        programPopoverIds: [],
        programPopoverTypeId: null,
        programPopoverItemId: null, // item picked from the list of a line with several
        programPopoverPos: null,
        programPopoverClosedKey: null,
        programPopoverClosedAt: 0,

        shiftProgramId: null, // item shown in the shift popover instead of the shift
        programRowsAll: false,

        programToDelete: null,
        programDeleteError: '',
        programDeleting: false,

        initProgramView() {
            Alpine.effect(() => {
                const boundary = parseBoundaryTime(this.plan?.day_boundary_time || '00:00');
                this.programLines = timelineProgram(this.programItems, boundary);
            });
            // Computed once per change: every list row asks for its items
            Alpine.effect(() => {
                this.programByShift = itemsByShift(this.shiftTypes || [], this.programItems);
                // A live update may have taken the row away from under an open popover
                this.$nextTick(() => this.programPopoverKey?.startsWith(LIST_KEY_PREFIX) && this.positionProgramPopover());
            });
            const follow = () => this.programPopoverKey !== null && this.positionProgramPopover();
            document.addEventListener('scroll', follow, { passive: true, capture: true });
            window.addEventListener('resize', follow);
        },

        /** The program is extra information: the plan stays usable without it, so a failure is only logged. */
        async fetchProgram() {
            try {
                const response = await fetch(`/api/plans/${this.planToken}/program`);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return await response.json();
            } catch (e) {
                console.error('Error loading the program:', e);
                return null;
            }
        },

        /** Takes over the answer of fetchProgram; a failed request keeps what is shown. */
        applyProgram(items) {
            if (!items) return;
            this.programItems = items;
            this.programLoaded = true;
        },

        async loadProgram() {
            const first = !this.programLoaded;
            this.applyProgram(await this.fetchProgram());
            // A program that arrives after the views are drawn can add days in front of the shifts: find
            // today and the active day again
            if (!first || !this.programLoaded) return;
            if (this.isTimelineView) this.$nextTick(() => this.initTimeline());
            else if (this.timetableProgramVisible) this.$nextTick(() => this.initTimetableActiveDay());
        },

        // --- Program at the shift rows of the lists ---

        shiftProgramOf(shift) {
            return this.programByShift.get(shift.id) || NO_ITEMS;
        },

        programCountLabel(count) {
            return count === 1
                ? this.$t('shift_plans.view.program_count_one')
                : this.$t('shift_plans.view.program_count', { count });
        },

        listProgramKey(shift, item) {
            return `${LIST_KEY_PREFIX}${shift.id}:${item.id}`;
        },

        openListProgramPopover(shift, item) {
            this.openProgramPopover(null, { key: this.listProgramKey(shift, item), ids: [item.id] });
        },

        get timelineProgramVisible() {
            return this.timelineProgramShown && this.programItems.length > 0;
        },

        toggleTimelineProgram() {
            this.changeTimelineScale(() => {
                this.timelineProgramShown = !this.timelineProgramShown;
                this.timelineProgramMark = null;
                try {
                    localStorage.setItem(HIDDEN_KEY, this.timelineProgramShown ? '1' : '0');
                } catch (e) { /* not persisted */ }
                return this.$t(this.timelineProgramShown ? 'shift_plans.view.program_shown' : 'shift_plans.view.program_hidden');
            });
        },

        // --- Lines of the timetable ---

        /** Whether there is anything to draw: an item linked to a shift type of the plan. */
        get timetableProgramAvailable() {
            return (this.shiftTypes || []).some(type => this.programLines.has(type.id));
        },

        get timetableProgramVisible() {
            return this.timetableProgramShown && this.timetableProgramAvailable;
        },

        toggleTimetableProgram() {
            this.timetableProgramShown = !this.timetableProgramShown;
            this.timetableProgramNotice = this.$t(this.timetableProgramShown ? 'shift_plans.view.program_shown' : 'shift_plans.view.program_hidden');
            try {
                localStorage.setItem(TIMETABLE_KEY, this.timetableProgramShown ? '1' : '0');
            } catch (e) { /* not persisted */ }
        },

        /** The column of the type makes room for lines, on all days alike so that nothing jumps. */
        timetableColumnHasProgram(typeId) {
            return this.timetableProgramVisible && this.programLines.has(typeId);
        },

        /** Program lines of a column that start in a segment. */
        timetableProgramParts(typeId, day, segment) {
            if (!this.timetableProgramVisible) return [];
            return (this.programLines.get(typeId)?.get(day.dateKey) ?? [])
                .filter(part => part.start >= segment.start && part.start < segment.end);
        },

        /** 1 px off each real end, so that two items following each other stay apart. */
        timetableProgramStyle(part, segment) {
            const slot = 'var(--timetable-slot-height)';
            const gapTop = part.isContinuation ? 0 : 1;
            const gapBottom = part.continues ? 0 : 1;
            return {
                top: `calc(${part.start - segment.start} * ${slot} / 15 + ${gapTop}px)`,
                height: `calc(max(${slot}, ${part.end - part.start} * ${slot} / 15) - ${gapTop + gapBottom}px)`
            };
        },

        get programLinesStatic() {
            return window.matchMedia(PHONE_QUERY).matches;
        },

        /** Times of the lines a view draws, per day, so that the model has room for them. */
        programIntervals(typeIds) {
            const intervals = {};
            for (const typeId of typeIds) {
                for (const [day, parts] of this.programLines.get(typeId) ?? []) {
                    (intervals[day] ??= []).push(...parts.map(p => ({ start: p.start, end: p.end })));
                }
            }
            return intervals;
        },

        // --- Texts of an item ---

        programById(id) {
            return this.programItems.find(i => i.id === id) || null;
        },

        /** The German or English value of a field, falling back to the other one. */
        programText(item, field) {
            const de = item[`${field}_de${field === 'description' ? '_html' : ''}`];
            const en = item[`${field}_en${field === 'description' ? '_html' : ''}`];
            if (!this.plan.is_multilingual) return en || de || '';
            return (this.$locale() === 'de' ? de || en : en || de) || '';
        },

        programTitle(item) {
            return item ? itemTitle({ plan: this.plan, lang: () => this.$locale() }, item) : '';
        },

        programDescription(item) {
            const de = item.description_de_html || '';
            const en = item.description_en_html || '';
            if (!this.plan.is_multilingual) return en || de;
            return this.$locale() === 'de' ? de || en : en || de;
        },

        /** The usable links of an item. Without own labels, two links are numbered to tell them apart. */
        programLinks(item) {
            const links = ['link', 'link2']
                .map(key => ({ url: safeLinkUrl(item[`${key}_url`]), label: this.programText(item, `${key}_label`) }))
                .filter(link => link.url);
            return links.map((link, i) => ({
                url: link.url,
                label: link.label || (links.length > 1
                    ? this.$t('shift_plans.view.link_numbered', { n: i + 1 })
                    : this.$t('shift_plans.view.link_default')),
            }));
        },

        /** "14:00–14:45"; from a day on the end names its weekday. */
        programTime(item) {
            const start = parseDateTime(item.start_time);
            const end = addMinutes(start, item.duration);
            const weekday = item.duration >= 1440 ? `${formatDate(end, this.$locale(), { weekday: 'short' })} ` : '';
            return `${formatTime(start, this.$locale())}–${weekday}${formatTime(end, this.$locale())}`;
        },

        programDate(item) {
            const start = parseDateTime(item.start_time);
            const day = logicalDay(start, parseBoundaryTime(this.plan.day_boundary_time || '00:00'));
            return this.withEventDay(formatDate(start, this.$locale(), { weekday: 'short', day: 'numeric', month: 'short' }), day);
        },

        programDuration(item) {
            return formatDuration(item.duration);
        },

        /** The duration in words, for screen readers. */
        programDurationWords(item) {
            const hours = Math.floor(item.duration / 60);
            const minutes = item.duration % 60;
            return [
                hours ? this.$t('shift_plans.view.program_hours', { n: hours }) : '',
                minutes ? this.$t('shift_plans.view.program_minutes', { n: minutes }) : '',
            ].filter(Boolean).join(' ');
        },

        programRowLabel(item) {
            return `${this.programTime(item)}, ${this.programDurationWords(item)}: ${this.programTitle(item)}`;
        },

        programTypeNames(item) {
            return this.shiftTypes.filter(t => item.type_ids.includes(t.id)).map(t => this.typeTitle(t)).join(', ');
        },

        /** What shifts are missing for an item (admins, in the popover of a line). */
        programIssues(item) {
            const page = {
                types: this.shiftTypes,
                $t: (key, values) => this.$t(key, values),
                time: d => formatTime(d, this.$locale()),
                typeTitle: t => this.typeTitle(t),
            };
            return itemIssues(page, item).filter(i => i.problem.kind !== 'no_type');
        },

        // --- Rows and detail view of the shift popover ---

        get shiftProgram() {
            const shift = this.shiftPopoverShift;
            return shift ? itemsForShift(shift, this.programItems) : [];
        },

        get shiftProgramItem() {
            return this.shiftProgramId === null ? null : this.shiftProgram.find(i => i.id === this.shiftProgramId) || null;
        },

        programRows(items) {
            return this.programRowsAll || items.length <= ROWS_MAX ? items : items.slice(0, ROWS_MAX - 1);
        },

        programRowsHidden(items) {
            return items.length - this.programRows(items).length;
        },

        showShiftProgramItem(id) {
            this.shiftProgramId = id;
            this.afterPopoverFlip('shift_popover', '[data-program-title]');
        },

        leaveShiftProgramItem() {
            const id = this.shiftProgramId;
            this.shiftProgramId = null;
            this.afterPopoverFlip('shift_popover', `[data-program-row="${id}"]`);
        },

        /** After the content of a popover changed: scroll up, place it again and move the focus. */
        afterPopoverFlip(popoverId, focus) {
            this.$nextTick(() => {
                const popover = document.getElementById(popoverId);
                if (!popover) return;
                popover.scrollTop = 0;
                if (popoverId === POPOVER_ID) this.positionProgramPopover();
                else this.positionShiftPopover();
                (popover.querySelector(focus) || popover).focus({ preventScroll: true });
            });
        },

        // --- Popover of a program line ---

        get programPopoverItems() {
            return this.programPopoverIds.map(id => this.programById(id)).filter(Boolean);
        },

        /** The item shown in detail: the picked one, or the only one of the line. */
        get programPopoverItem() {
            const items = this.programPopoverItems;
            if (this.programPopoverItemId !== null) return items.find(i => i.id === this.programPopoverItemId) || null;
            return this.programPopoverIds.length === 1 ? items[0] || null : null;
        },

        /** What holds the anchors: the sideways scroller of timeline and timetable, the page in the lists. */
        programScroller() {
            if (this.isTimelineView) return this.$refs.timelineScroll;
            return this.isTimetableView ? this.$refs.timetableBody : document.documentElement;
        },

        programPopoverAnchor() {
            return this.programScroller()?.querySelector(`[data-program-key="${this.programPopoverKey}"]`);
        },

        openProgramPopover(typeId, part) {
            // A click on the open line first dismisses the popover (light dismiss); do not reopen it
            if (part.key === this.programPopoverClosedKey && Date.now() - this.programPopoverClosedAt < REOPEN_GUARD_MS) return;
            const popover = document.getElementById(POPOVER_ID);
            if (!popover) return;
            this.programPopoverKey = part.key;
            this.programPopoverIds = part.ids;
            this.programPopoverTypeId = typeId;
            this.programPopoverItemId = null;
            this.programRowsAll = false;
            this.programPopoverPos = null; // hidden until measured
            if (!popover.matches(':popover-open')) popover.showPopover();
            this.$nextTick(() => {
                this.positionProgramPopover();
                popover.focus({ preventScroll: true });
            });
        },

        positionProgramPopover() {
            const popover = document.getElementById(POPOVER_ID);
            const scroller = this.programScroller();
            if (!popover || !scroller || this.programPopoverKey === null) return;
            const anchor = this.programPopoverAnchor();
            const top = this.isTimetableView ? this.timetableStickyTop() : this.$refs.planToolbar?.offsetHeight || 0;
            if (!anchor || anchorOutOfView(anchor, scroller, top)) {
                return this.closeProgramPopover(false);
            }
            this.programPopoverPos = popoverPosition(popover, anchor, this.programPopoverPos?.side);
        },

        closeProgramPopover(returnFocus = true) {
            const anchor = returnFocus ? this.programPopoverAnchor() : null;
            const popover = document.getElementById(POPOVER_ID);
            if (popover?.matches(':popover-open')) popover.hidePopover();
            this.programPopoverKey = null;
            this.programPopoverPos = null;
            anchor?.focus({ preventScroll: true });
        },

        onProgramPopoverToggle(event) {
            if (event.newState !== 'closed') return;
            this.programPopoverClosedKey = this.programPopoverKey;
            this.programPopoverClosedAt = Date.now();
            this.programPopoverKey = null;
            this.programPopoverPos = null;
        },

        showProgramPopoverItem(id) {
            this.programPopoverItemId = id;
            this.afterPopoverFlip(POPOVER_ID, '[data-program-title]');
        },

        leaveProgramPopoverItem() {
            const id = this.programPopoverItemId;
            this.programPopoverItemId = null;
            this.afterPopoverFlip(POPOVER_ID, `[data-program-row="${id}"]`);
        },

        // --- Admin actions ---

        /**
         * Closes the popover and leaves the focus on the box it hung at, so that the dialog that opens
         * next gives it back there.
         */
        leavePopovers() {
            if (this.programPopoverKey !== null) this.closeProgramPopover(true);
            if (this.shiftPopoverId !== null) this.closeShiftPopover(true);
        },

        programEdit(item) {
            this.leavePopovers();
            this.$dispatch('coord-program-item', { id: item.id });
        },

        programAddShift(issue) {
            this.leavePopovers();
            addShiftFor({ types: this.shiftTypes, shiftModal: this.shiftModal }, issue.problem);
        },

        askProgramDelete(item) {
            this.leavePopovers();
            this.programToDelete = item;
            this.programDeleteError = '';
            document.getElementById('program_delete_modal')?.showModal();
        },

        async deleteProgramItem(dialog) {
            if (!this.programToDelete || this.programDeleting) return;
            this.programDeleting = true;
            this.programDeleteError = '';
            try {
                const response = await fetch(`/api/plans/${this.planToken}/program/${this.programToDelete.id}`, {
                    method: 'DELETE',
                    headers: { 'X-Admin-Token': this.adminToken },
                });
                if (!response.ok) throw new Error((await response.text()).trim() || `HTTP ${response.status}`);
                dialog.close();
                await this.loadProgram();
            } catch (e) {
                this.programDeleteError = e.message;
            } finally {
                this.programDeleting = false;
            }
        },
    };
}

/**
 * The names the dialog of a program item (program-modal.js) expects from the surrounding scope, on top
 * of those of `shiftPlanView`.
 */
document.addEventListener('alpine:init', () => {
    Alpine.data('planProgramHost', () => ({
        busy: false,
        lastUndo: null, // the plan page has no undo
        modalError: {
            hasError: false,
            errorTitle: '',
            errorDetails: null,
            showTechnicalDetails: false,
            copyErrorDetails() {
                navigator.clipboard?.writeText(JSON.stringify(this.errorDetails, null, 2));
            },
        },

        get types() {
            return this.shiftTypes;
        },

        async api(method, path, body) {
            const response = await fetch(`/api/plans/${this.planToken}${path}`, {
                method,
                headers: {
                    'X-Admin-Token': this.adminToken,
                    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                },
                body: body !== undefined ? JSON.stringify(body) : undefined,
            });
            if (!response.ok) throw new Error((await response.text()).trim() || `HTTP ${response.status}`);
        },

        load() {
            return this.loadProgram();
        },

        clearErrors() {
            this.modalError.hasError = false;
        },

        fail(error) {
            console.error(error);
            Object.assign(this.modalError, {
                hasError: true,
                errorTitle: error.message || this.$t('coord.error_action'),
                errorDetails: { message: error.message },
                showTechnicalDetails: false,
            });
        },

        showToast() { /* no toasts on the plan page */ },
        plural() {
            return '';
        },

        lang() {
            return this.$locale();
        },
        time(date) {
            return formatTime(date, this.$locale());
        },
        dayLabel(date) {
            return formatDate(date, this.$locale(), { weekday: 'short', day: '2-digit', month: '2-digit' });
        },
    }));
});
