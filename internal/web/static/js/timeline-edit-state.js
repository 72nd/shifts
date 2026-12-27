// Edit mode of the timeline ("Zeiten ändern"), mixed into the `shiftPlanView` Alpine component (see composeView in
// shift-plan-view.js): an admin drags or resizes shifts or moves them with the arrow keys. The changes are a draft
// shown only by the timeline; "Save" writes them in one go, "Cancel" drops them, both end the mode. A drag or click on
// a free spot of a row opens the shift dialog for a new shift, which saves at once and is no part of the draft.
// The maths is in timeline-edit.js. It relies on the host for `plan`, `shiftTypes`, `isAdmin`, `adminToken`, `programItems`,
// `handleShiftsUpdate`, `detectCollisions`, `setViewMode`, `handleRealtimeChange` and `openShiftModal`.
//
// Nothing is added per bar: the scroller has delegated listeners, and the pointer is followed on the window only
// while a button is held. During a drag only the small `timelineGhost` object changes; the model is rebuilt on release.
import { Modal } from './modal.js';
import { addMinutes, parseDateTime, serializeDateTime, formatTime, formatDate } from './datetime.js';
import { parseBoundaryTime } from './timetable-view-layout.js';
import { toAbs, fromAbs, minuteAt, computeEdit, computeNew, isInPlan, applyDraft, setDraft, pruneDraft } from './timeline-edit.js';

const WIDE_SCREEN = '(min-width: 768px)'; // as the zoom: a desktop feature (Tailwind md)
const DRAG_PX = 4; // below this a press stays a click and opens the popover
const HANDLE_PX = 8;
const HANDLE_SHARE = 0.25; // a handle takes at most a quarter of a short bar
const MAGNET_PX = 8;
const EDGE_PX = 40; // auto-scroll zone at the sides of the scroller
const SCROLL_PX = 14; // fastest auto-scroll per frame
const KEY_SAVE_MS = 700;
const KEY_STEP = 15;
const BATCH_SIZE = 100; // limit of the batch endpoint
// Ctrl/Cmd+Z stays with the browser in these
const TEXT_FIELDS = 'input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]';

/** x of a time, the reverse of minuteAt: in a gap or between spans the nearer edge, outside the outermost scale. */
function xAt(spans, abs) {
    const normal = spans.filter(span => !span.gap);
    if (!normal.length) return 0;
    const scale = span => (span.right - span.left) / (span.end - span.start);
    const first = spans[0];
    const last = spans[spans.length - 1];
    if (abs < first.start) return first.left - (first.start - abs) * scale(normal[0]);
    if (abs > last.end) return last.right + (abs - last.end) * scale(normal[normal.length - 1]);
    let previous = first;
    for (const span of spans) {
        if (abs < span.start) return abs - previous.end <= span.start - abs ? previous.right : span.left;
        if (abs <= span.end) {
            if (span.gap) return abs - span.start <= span.end - abs ? span.left : span.right;
            return span.left + (abs - span.start) * scale(span);
        }
        previous = span;
    }
    return last.right;
}

const valueOf = shift => ({ start_time: shift.start_time, duration: shift.duration });

/** Returns a fresh object per component: state must not be shared between instances. */
export function timelineEditState() {
    // Not reactive on purpose: nothing of this is shown directly
    const titles = new Map(); // shift id -> type title, so a deleted shift can still be named
    let history = []; // earlier drafts, for Ctrl/Cmd+Z
    let press = null; // pointer drag, from pointerdown to pointerup
    let keys = null; // pending keyboard change
    let saving = false;
    let deferredScope = null; // realtime reload that waits for the drag or save
    let frame = 0;
    let suppressClick = false;
    let warnUnload = null;

    return {
        timelineEditOn: false, // off after every page load
        timelineDraft: {}, // unsaved changes, see timeline-edit.js; replaced on every change
        timelineGhost: null, // { left, top, width, height, time, outside } in viewport px
        timelineEditAnnounce: '', // live region
        timelineEditNotice: '', // problem that is not a server error
        timelineSaveError: new Modal('timeline_edit_save_modal'),
        timelineEditError: new Modal('timeline_edit_error'), // inline, when saving without the dialog
        timelineSaveRows: [],
        timelineSaveRunning: false,
        timelinePendingView: null, // view to open once the changes are discarded

        get timelineEditBusy() {
            return Boolean(press || keys || saving);
        },

        get timelineChangeCount() {
            return Object.keys(this.timelineDraft).length;
        },

        /** What the timeline draws: the saved shifts with the draft on top. */
        timelineDraftTypes(types) {
            return applyDraft(types, this.timelineDraft);
        },

        timelineShiftValues() {
            const values = new Map();
            for (const type of this.shiftTypes) {
                for (const shift of type.shifts || []) values.set(shift.id, valueOf(shift));
            }
            return values;
        },

        // --- Mode ---

        startTimelineEdit() {
            if (this.timelineEditOn || this.shiftEditOn || !this.isAdmin || !window.matchMedia(WIDE_SCREEN).matches) return;
            warnUnload = event => { if (this.timelineChangeCount) event.preventDefault(); };
            window.addEventListener('beforeunload', warnUnload);
            this.timelineEditOn = true;
            this.timelineEditAnnounce = this.$t('shift_plans.view.timeline_edit_keys');
        },

        /** Leaves the mode and drops what is not saved. */
        endTimelineEdit() {
            if (!this.timelineEditOn) return;
            this.cancelTimelineDrag();
            this.dropTimelineKeys();
            window.removeEventListener('beforeunload', warnUnload);
            this.timelineEditOn = false;
            this.timelineEditNotice = '';
            this.timelineEditError.clearError();
            history = [];
            const changed = this.timelineChangeCount > 0;
            this.timelineDraft = {};
            if (changed) this.detectCollisions();
            document.getElementById('timeline_edit_save_modal')?.close();
            document.getElementById('timeline_edit_discard_modal')?.close();
        },

        /** "Cancel": asks only if there is something to lose. `view`: the view to open afterwards. */
        cancelTimelineEdit(view = null) {
            this.flushTimelineKeys();
            this.timelinePendingView = view;
            if (this.timelineChangeCount) document.getElementById('timeline_edit_discard_modal').showModal();
            else this.discardTimelineEdit();
        },

        discardTimelineEdit() {
            const view = this.timelinePendingView;
            this.timelinePendingView = null;
            this.endTimelineEdit();
            if (view === 'shift-edit') this.startShiftEdit(); // asked for from the admin menu, see shift-edit-state.js
            else if (view) this.setViewMode(view);
        },

        /** Called after the saved shifts changed: a change someone else made wins over the draft. */
        pruneTimelineDraft() {
            const { draft, dropped } = pruneDraft(this.timelineDraft, this.timelineShiftValues());
            if (!dropped.length) return;
            this.timelineDraft = draft;
            this.timelineEditNotice = this.$t('shift_plans.view.timeline_edit_stale',
                { names: dropped.map(id => titles.get(id)).join(', ') });
        },

        // --- Realtime ---

        /** Remember a reload that must not happen now; several become one. */
        deferTimelineReload(scope) {
            if (deferredScope === null || deferredScope === scope || deferredScope === 'participants') deferredScope = scope;
            else if (scope === 'plan') deferredScope = 'plan';
            else if (deferredScope !== 'plan' && scope !== 'participants') deferredScope = 'shifts';
        },

        releaseTimelineReload() {
            if (this.timelineEditBusy || deferredScope === null) return;
            const scope = deferredScope;
            deferredScope = null;
            this.handleRealtimeChange(scope)?.catch(error => console.error('Error reloading after edit:', error));
        },

        // --- What is being edited ---

        timelineEditSubject(id) {
            const type = this.timelineDraftTypes(this.shiftTypes).find(t => t.shifts?.some(s => s.id === id));
            const shift = type?.shifts.find(s => s.id === id);
            const start = shift && parseDateTime(shift.start_time);
            if (!start) return null;
            return { id, shift, type, start: toAbs(start), duration: shift.duration };
        },

        /** Edges the dragged shift snaps to: the other shifts of the row and its program items (while shown). */
        timelineEditTargets(subject) {
            const targets = [];
            const add = (startTime, duration) => {
                const start = parseDateTime(startTime);
                if (start) targets.push(toAbs(start), toAbs(start) + duration);
            };
            for (const shift of subject.type.shifts) {
                if (shift.id !== subject.id) add(shift.start_time, shift.duration);
            }
            if (this.timelineProgramVisible) {
                for (const item of this.programItems) {
                    if (item.type_ids.includes(subject.type.id)) add(item.start_time, item.duration);
                }
            }
            return targets;
        },

        /** Time scale of a row from its drawn segments, x in content coordinates of the scroller. */
        timelineSpans(track) {
            const scroller = this.$refs.timelineScroll;
            const origin = scroller.getBoundingClientRect().left - scroller.scrollLeft;
            const boundary = parseBoundaryTime(this.plan.day_boundary_time || '00:00');
            const dayElements = track.querySelectorAll(':scope > .timeline-day');
            const spans = [];
            this.timetableModel.days.forEach((day, i) => {
                const base = toAbs(day.date) + boundary;
                const segments = dayElements[i]?.querySelectorAll(':scope > .timeline-seg, :scope > .timeline-gap') ?? [];
                day.segments.forEach((segment, j) => {
                    const rect = segments[j]?.getBoundingClientRect();
                    // The band of an opened gap covers the same time as the segment drawn after it
                    if (!rect || segment.expanded) return;
                    spans.push({
                        left: rect.left - origin, right: rect.right - origin,
                        start: base + segment.start, end: base + segment.end, gap: segment.kind === 'gap'
                    });
                });
            });
            return spans;
        },

        // --- Pointer ---

        timelinePointerDown(event) {
            if (!this.timelineEditOn || press || event.button !== 0 || event.pointerType === 'touch') return;
            const bar = event.target.closest('.timeline-bar');
            const slot = !bar && event.target.closest('.timeline-track .timeline-seg');
            if (!bar && !slot) return;
            this.flushTimelineKeys();
            const subject = bar ? this.timelineEditSubject(Number(bar.dataset.shiftId)) : this.timelineNewSubject(slot);
            if (!subject) return;

            let mode = 'create';
            if (bar) {
                const rect = bar.getBoundingClientRect();
                const handle = Math.min(HANDLE_PX, rect.width * HANDLE_SHARE);
                mode = 'move';
                if (event.clientX - rect.left <= handle && !bar.classList.contains('is-continuation')) mode = 'start';
                else if (rect.right - event.clientX <= handle && !bar.classList.contains('is-continued')) mode = 'end';
            }

            const scroller = this.$refs.timelineScroll;
            const listeners = {
                pointermove: e => this.timelinePointerMove(e),
                pointerup: e => this.timelinePointerUp(e),
                pointercancel: e => { if (e.pointerId === press?.pointerId) this.cancelTimelineDrag(); },
                lostpointercapture: e => { if (e.pointerId === press?.pointerId && press.active) this.cancelTimelineDrag(); }
            };
            press = {
                ...subject, mode, anchor: bar || slot.closest('.timeline-track'), scroller, listeners,
                // A click that closes a popover must not open the dialog as well
                popoverWasOpen: this.shiftPopoverId !== null || this.programPopoverKey !== null,
                pointerId: event.pointerId,
                downX: event.clientX, downY: event.clientY, clientX: event.clientX, free: event.altKey,
                active: false, result: null
            };
            for (const [name, listener] of Object.entries(listeners)) window.addEventListener(name, listener);
        },

        startTimelineDrag() {
            const scroller = press.scroller;
            press.active = true;
            // Captured only now: a captured press would take the click away from the bar
            try {
                scroller.setPointerCapture(press.pointerId);
            } catch (e) { /* pointer already gone; pointerup or pointercancel follows */ }
            if (this.shiftPopoverId !== null) this.closeShiftPopover(false);
            this.timelineMarkId = null;
            this.measureTimelinePress();
            const cursor = { move: 'is-moving', create: 'is-creating' }[press.mode] || 'is-resizing';
            scroller.classList.add('is-dragging', cursor);
            press.parts = press.mode === 'create' ? [] : scroller.querySelectorAll(`.timeline-bar[data-shift-id="${press.id}"]`);
            press.parts.forEach(part => part.classList.add('is-drag-source'));
        },

        /** Time scale, pointer time and magnets of the pressed row. */
        measureTimelinePress() {
            const { scroller } = press;
            press.spans = this.timelineSpans(press.anchor.closest('.timeline-track'));
            press.from = minuteAt(press.spans, press.downX - scroller.getBoundingClientRect().left + scroller.scrollLeft);
            const scale = press.spans.find(span => !span.gap);
            press.tolerance = scale ? MAGNET_PX * (scale.end - scale.start) / (scale.right - scale.left) : 0;
            press.targets = this.timelineEditTargets(press);
        },

        timelinePointerMove(event) {
            if (!press || event.pointerId !== press.pointerId) return;
            press.clientX = event.clientX;
            press.free = event.altKey;
            if (!press.active) {
                if (Math.hypot(event.clientX - press.downX, event.clientY - press.downY) < DRAG_PX) return;
                this.startTimelineDrag();
            }
            if (!frame) frame = requestAnimationFrame(() => this.updateTimelineDrag());
        },

        /** Once per frame: scroll at the edges, compute the new time and place the ghost. */
        updateTimelineDrag() {
            frame = 0;
            if (!press?.active) return;
            const { scroller } = press;
            const box = scroller.getBoundingClientRect();
            const depth = Math.max(box.left + EDGE_PX - press.clientX, 0) || -Math.max(press.clientX - (box.right - EDGE_PX), 0);
            if (depth) {
                const before = scroller.scrollLeft;
                scroller.scrollLeft -= Math.sign(depth) * Math.ceil(SCROLL_PX * Math.min(Math.abs(depth) / EDGE_PX, 1));
                if (scroller.scrollLeft !== before) frame = requestAnimationFrame(() => this.updateTimelineDrag());
            }
            const at = minuteAt(press.spans, press.clientX - box.left + scroller.scrollLeft);
            const { mode, targets, tolerance, free } = press;
            press.result = mode === 'create'
                ? computeNew({ from: press.from, to: at, targets, tolerance, free })
                : computeEdit({ mode, start: press.start, duration: press.duration, delta: at - press.from, targets, tolerance, free });
            this.showTimelineGhost(press.spans, press.anchor, press.result);
        },

        timelinePointerUp(event) {
            if (!press || event.pointerId !== press.pointerId) return;
            if (!press.active) {
                // A click: a bar handles it itself, a free spot gets a new shift
                if (press.mode === 'create' && !press.popoverWasOpen) this.addTimelineShift();
                return this.cancelTimelineDrag();
            }
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            press.clientX = event.clientX;
            press.free = event.altKey;
            this.updateTimelineDrag();
            const { mode, type, id, start, duration, result } = press;
            const anchorX = this.timelineGhost?.left ?? null;
            const outside = this.timelineGhost?.outside;
            const unchanged = result.start === start && result.duration === duration;
            this.stopTimelineDrag(false);
            if (outside) this.timelineEditAnnounce = this.$t('shift_plans.view.timeline_edit_outside');
            else if (mode === 'create') this.openTimelineShift(type, result);
            else if (!unchanged) this.commitTimelineEdit(id, result, anchorX);
            this.releaseTimelineReload();
        },

        cancelTimelineDrag() {
            if (!press) return;
            this.stopTimelineDrag(true);
            this.releaseTimelineReload();
        },

        /** Removes everything a drag added. `buttonHeld`: the release is still to come and must not click. */
        stopTimelineDrag(buttonHeld) {
            const { listeners, scroller, parts, pointerId, active } = press;
            press = null;
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            for (const [name, listener] of Object.entries(listeners)) window.removeEventListener(name, listener);
            if (!active) return;
            if (scroller.hasPointerCapture?.(pointerId)) scroller.releasePointerCapture(pointerId);
            scroller.classList.remove('is-dragging', 'is-moving', 'is-resizing');
            parts.forEach(part => part.classList.remove('is-drag-source'));
            this.timelineGhost = null;
            // The click follows pointerup in the same task
            suppressClick = true;
            const allow = () => setTimeout(() => { suppressClick = false; }, 0);
            if (buttonHeld) window.addEventListener('pointerup', allow, { once: true, capture: true });
            else allow();
        },

        /** Capture listener on the scroller: swallows the click that ends a drag, so no popover opens. */
        timelineClickCapture(event) {
            if (!suppressClick) return;
            suppressClick = false;
            event.stopPropagation();
            event.preventDefault();
        },

        // --- New shift ---

        /** The row of a free spot, in the shape of an edit subject without a shift. */
        timelineNewSubject(slot) {
            const id = Number(slot.closest('.timeline-track').dataset.typeId);
            const type = this.timelineDraftTypes(this.shiftTypes).find(t => t.id === id);
            return type && { id: null, type };
        },

        /** Click without a drag on a free spot. */
        addTimelineShift() {
            this.measureTimelinePress();
            const { type, from, targets, tolerance, free } = press;
            const range = computeNew({ from, targets, tolerance, free });
            if (this.isTimelineStartInPlan(range.start)) this.openTimelineShift(type, range);
            else this.timelineEditAnnounce = this.$t('shift_plans.view.timeline_edit_outside');
        },

        openTimelineShift(type, { start, duration }) {
            const saved = this.shiftTypes.find(t => t.id === type.id);
            this.openShiftModal(null, saved, false, fromAbs(start), duration);
        },

        isTimelineStartInPlan(start) {
            return isInPlan(start, parseBoundaryTime(this.plan.day_boundary_time || '00:00'),
                String(this.plan.start_date).slice(0, 10), String(this.plan.end_date).slice(0, 10));
        },

        // --- Ghost ---

        timelineEditTime(start, duration) {
            const locale = this.$locale();
            const from = fromAbs(start);
            return {
                date: formatDate(from, locale, { weekday: 'short', day: 'numeric', month: 'numeric' }),
                time: `${formatTime(from, locale)} – ${formatTime(addMinutes(from, duration), locale)}`
            };
        },

        showTimelineGhost(spans, bar, { start, duration }) {
            const scroller = this.$refs.timelineScroll;
            const box = scroller.getBoundingClientRect();
            const rect = bar.getBoundingClientRect();
            const left = xAt(spans, start);
            const outside = !this.isTimelineStartInPlan(start);
            const { date, time } = this.timelineEditTime(start, duration);
            this.timelineGhost = {
                left: box.left - scroller.scrollLeft + left,
                top: rect.top,
                width: Math.max(xAt(spans, start + duration) - left, HANDLE_PX),
                height: rect.height,
                time: outside ? this.$t('shift_plans.view.timeline_edit_outside') : `${date} ${time}`,
                outside
            };
        },

        timelineGhostStyle() {
            const ghost = this.timelineGhost;
            return ghost && { left: `${ghost.left}px`, top: `${ghost.top}px`, width: `${ghost.width}px`, height: `${ghost.height}px` };
        },

        // --- Keyboard ---

        /** Arrow keys on a focused bar. */
        timelineBarKey(event) {
            if (!this.timelineEditOn || press || event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            const bar = event.target.closest('.timeline-bar');
            if (!bar) return;
            event.preventDefault(); // the scroller must not move
            const id = Number(bar.dataset.shiftId);
            if (keys && keys.id !== id) this.flushTimelineKeys();
            let pending = keys;
            if (!pending) {
                const subject = this.timelineEditSubject(id);
                if (!subject) return;
                pending = { ...subject, spans: this.timelineSpans(bar.closest('.timeline-track')), result: subject, timer: 0 };
            }
            const next = computeEdit({
                mode: event.shiftKey ? 'end' : 'move', start: pending.result.start, duration: pending.result.duration,
                delta: event.key === 'ArrowLeft' ? -KEY_STEP : KEY_STEP
            });
            if (!this.isTimelineStartInPlan(next.start)) {
                this.timelineEditAnnounce = this.$t('shift_plans.view.timeline_edit_outside');
                return;
            }
            clearTimeout(pending.timer);
            keys = pending;
            keys.result = next;
            keys.timer = setTimeout(() => this.flushTimelineKeys(), KEY_SAVE_MS);
            this.showTimelineGhost(keys.spans, bar, next);
            this.announceTimelineMove(keys.type, next);
        },

        /** Saves the pending keyboard change as one step. */
        flushTimelineKeys() {
            if (!keys) return;
            const { id, start, duration, result, timer } = keys;
            const anchorX = this.timelineGhost?.left ?? null;
            clearTimeout(timer);
            keys = null;
            this.timelineGhost = null;
            if (result.start !== start || result.duration !== duration) {
                const focused = document.activeElement?.dataset?.shiftId === String(id);
                this.commitTimelineEdit(id, result, anchorX, focused);
            }
            this.releaseTimelineReload();
        },

        dropTimelineKeys() {
            if (!keys) return;
            clearTimeout(keys.timer);
            keys = null;
            this.timelineGhost = null;
            this.releaseTimelineReload();
        },

        /** Window keydown while the timeline is shown: Esc and Ctrl/Cmd+Z. */
        timelineEditKeydown(event) {
            if (!this.timelineEditOn) return;
            if (event.key === 'Escape') {
                if (press?.active) {
                    event.preventDefault();
                    this.cancelTimelineDrag();
                } else {
                    this.dropTimelineKeys();
                }
                return;
            }
            if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'z') return;
            if (event.target.closest?.(TEXT_FIELDS) || document.querySelector('dialog[open]')) return;
            event.preventDefault();
            if (press) return;
            this.flushTimelineKeys();
            this.undoTimelineEdit();
        },

        announceTimelineMove(type, { start, duration }) {
            const { date, time } = this.timelineEditTime(start, duration);
            this.timelineEditAnnounce = this.$t('shift_plans.view.timeline_edit_moved', { type: this.typeTitle(type), time: `${date} ${time}` });
        },

        // --- Draft ---

        /** A finished drag or key change goes into the draft. */
        commitTimelineEdit(id, result, anchorX, focus = false) {
            const subject = this.timelineEditSubject(id);
            if (!subject) return;
            titles.set(id, this.typeTitle(subject.type));
            const after = { start_time: serializeDateTime(fromAbs(result.start)), duration: result.duration };
            history.push(this.timelineDraft);
            this.timelineEditNotice = '';
            this.showTimelineDraft(setDraft(this.timelineDraft, id, valueOf(subject.shift), after), { id, anchorX, focus });
            this.announceTimelineMove(subject.type, result);
        },

        undoTimelineEdit() {
            const previous = history.pop();
            if (!previous) return;
            const id = Number(Object.keys({ ...previous, ...this.timelineDraft })
                .find(key => previous[key] !== this.timelineDraft[key]));
            this.showTimelineDraft(previous, { id });
            this.pruneTimelineDraft();
            const subject = this.timelineEditSubject(id);
            if (subject) this.announceTimelineMove(subject.type, subject);
        },

        /** Replaces the draft; `anchor` keeps the edited shift where the eye is. */
        showTimelineDraft(draft, anchor) {
            const scroller = this.$refs.timelineScroll;
            const barOf = () => scroller?.querySelector(`.timeline-bar[data-cell-key="${anchor.id}"]`);
            let x = anchor.anchorX ?? null;
            if (x === null) {
                const left = barOf()?.getBoundingClientRect().left;
                const box = scroller?.getBoundingClientRect();
                if (left >= box?.left && left < box?.right) x = left; // off screen: leave the view alone
            }
            this.timelineDraft = draft;
            this.detectCollisions();
            this.$nextTick(() => {
                const bar = barOf();
                if (!bar) return;
                if (x !== null) {
                    scroller.scrollLeft += bar.getBoundingClientRect().left - x;
                    this.syncTimelineHead();
                }
                if (anchor.focus) bar.focus({ preventScroll: true });
            });
        },

        // --- Saving ---

        /** "Save": asks first if people are signed up for a changed shift. */
        saveTimelineEdit() {
            if (saving) return;
            this.flushTimelineKeys();
            const before = this.timelineDraft;
            this.pruneTimelineDraft();
            // Something was just dropped: let the admin see that before saving the rest
            if (this.timelineDraft !== before) return;
            this.timelineEditNotice = '';
            const ids = Object.keys(this.timelineDraft).map(Number);
            if (!ids.length) return this.endTimelineEdit();
            const shifts = new Map(this.shiftTypes.flatMap(t => t.shifts || []).map(s => [s.id, s]));
            const text = value => {
                const { date, time } = this.timelineEditTime(toAbs(parseDateTime(value.start_time)), value.duration);
                return `${date} ${time}`;
            };
            this.timelineSaveRows = ids.map(id => ({
                id, title: titles.get(id), count: shifts.get(id).participants?.length || 0,
                from: text(this.timelineDraft[id].before), to: text(this.timelineDraft[id].after)
            }));
            this.timelineSaveError.clearError();
            this.timelineEditError.clearError();
            if (this.timelineSaveRows.some(row => row.count > 0)) document.getElementById('timeline_edit_save_modal').showModal();
            else this.writeTimelineDraft(this.timelineEditError);
        },

        /** Writes the draft. What the server took leaves the draft, so a second try sends the rest. */
        async writeTimelineDraft(errorTarget) {
            if (saving) return;
            saving = true;
            this.timelineSaveRunning = true;
            try {
                this.pruneTimelineDraft(); // a reload may have come in while the dialog was open
                const items = Object.entries(this.timelineDraft).map(([id, { after }]) => ({ id: Number(id), ...after }));
                for (let i = 0; i < items.length; i += BATCH_SIZE) {
                    const chunk = items.slice(i, i + BATCH_SIZE);
                    if (!await this.putTimelineShifts(chunk, errorTarget)) return;
                    this.applyTimelineValues(chunk);
                    history = []; // the saved steps cannot be undone any more
                }
                this.endTimelineEdit();
            } finally {
                saving = false;
                this.timelineSaveRunning = false;
                this.releaseTimelineReload();
            }
        },

        /** Saves start and duration only (the batch endpoint leaves every other field alone). */
        async putTimelineShifts(shifts, errorTarget) {
            const message = this.$t('shift_plans.view.timeline_edit_error');
            const { data } = await errorTarget.sendRequest(`/api/plans/${this.planToken}/shifts/batch`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'X-Admin-Token': this.adminToken },
                body: JSON.stringify({ shifts })
            }, message);
            if (data === null) return false;
            // Refused items come with status 200
            if (data.failed?.length) {
                errorTarget.setServerError(message, { message: data.failed.map(f => f.error).join(', '), body: data });
                return false;
            }
            return true;
        },

        /** Writes saved times into the loaded shifts and takes them out of the draft. */
        applyTimelineValues(items) {
            const loaded = new Map(this.shiftTypes.flatMap(t => t.shifts || []).map(s => [s.id, s]));
            // The draft entries go first, or they would count as overtaken by this very change
            const ids = new Set(items.map(item => item.id));
            this.timelineDraft = Object.fromEntries(Object.entries(this.timelineDraft).filter(([id]) => !ids.has(Number(id))));
            this.handleShiftsUpdate(items.filter(item => loaded.has(item.id))
                .map(item => ({ ...loaded.get(item.id), start_time: item.start_time, duration: item.duration })));
        }
    };
}
