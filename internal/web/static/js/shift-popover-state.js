// State and behaviour of the shift popover, shared by the timetable and the timeline and mixed into
// the `shiftPlanView` Alpine component (see composeView in shift-plan-view.js). The popover is a
// non-modal element in the top layer (Popover API), so no stacking context or clipping container
// of the views can hide it. Above 640 px it hangs at the clicked box (the anchor), below it is a
// bottom sheet. It relies on the host for `timetableModel`, `isTimelineView`, `isAdmin` and the
// shift handlers of the timetable (register, edit, remove, ...).
//
// Rendering lives in templates/partials/shift-popover.html.

const POPOVER_ID = 'shift_popover';
const SHEET_QUERY = '(max-width: 639px)'; // Tailwind's `sm` breakpoint
const REOPEN_GUARD_MS = 300;

/** Returns a fresh object per component: state must not be shared between instances. */
export function shiftPopoverState() {
    return {
        shiftPopoverId: null, // shift whose popover is open
        shiftPopoverAnchorKey: null, // drawn box (cellKey) the popover hangs at
        shiftPopoverPos: null, // { left, top } in viewport px, {} for the sheet; null while hidden or not yet measured
        shiftPopoverClosedId: null,
        shiftPopoverClosedAt: 0,

        /** One listener for the page lifetime; it only works while a popover is open. */
        initShiftPopover() {
            const follow = () => this.shiftPopoverId !== null && this.positionShiftPopover();
            // Capture: scroll events of the inner scrollers (timetable, timeline) do not bubble
            document.addEventListener('scroll', follow, { passive: true, capture: true });
            window.addEventListener('resize', follow);
        },

        /** More people than required (never for unlimited shifts). */
        isShiftOverbooked(shift) {
            return shift.required > 0 && shift.participantsCount > shift.required;
        },

        /** Screen reader and tooltip text of a shift box. */
        shiftLabel(shift) {
            const names = shift.participants.map(p => p.name).join(', ');
            const handovers = this.handoverNotes(shift).map(note => `, ${note}`).join('');
            const mine = this.isMyShift(shift) ? ` (${this.$t('shift_plans.view.shift_mine')})` : '';
            return `${shift.typeTitle}, ${shift.displayTime}, ${shift.fillText}${names ? ': ' + names : ''}${handovers}${mine}`;
        },

        /** The handovers of a box in words: the marker alone does not say with whom. */
        handoverNotes(shift) {
            const notes = [];
            if (shift?.handoverMinutes) notes.push(this.$t('shift_plans.view.handover_before', { minutes: shift.handoverMinutes }));
            if (shift?.handoverNextMinutes) notes.push(this.$t('shift_plans.view.handover_after', { minutes: shift.handoverNextMinutes }));
            return notes;
        },

        // The shift is looked up in the model, so the popover follows realtime updates
        get shiftPopoverShift() {
            if (this.shiftPopoverId === null) return null;
            for (const day of this.timetableModel.days) {
                for (const column of day.columns) {
                    const shift = column.shifts.find(s => s.id === this.shiftPopoverId && !s.isContinuation);
                    if (shift) return shift;
                }
            }
            return null;
        },

        /** The scroller that holds the anchor boxes of the active view. */
        shiftPopoverScroller() {
            return this.isTimelineView ? this.$refs.timelineScroll : this.$refs.timetableContainer;
        },

        shiftPopoverAnchor() {
            return this.shiftPopoverScroller()?.querySelector(`[data-cell-key="${this.shiftPopoverAnchorKey}"]`);
        },

        openShiftPopover(shift) {
            // A click on the open box first dismisses the popover (light dismiss); do not reopen it
            if (shift.id === this.shiftPopoverClosedId && Date.now() - this.shiftPopoverClosedAt < REOPEN_GUARD_MS) return;
            const popover = document.getElementById(POPOVER_ID);
            if (!popover) return;
            this.shiftPopoverId = shift.id;
            this.shiftPopoverAnchorKey = shift.cellKey;
            this.shiftPopoverPos = null; // hidden until measured
            if (!popover.matches(':popover-open')) popover.showPopover();
            this.$nextTick(() => {
                this.positionShiftPopover();
                popover.focus({ preventScroll: true });
            });
        },

        /** `returnFocus` is false when an action opens its own dialog, which takes the focus. */
        closeShiftPopover(returnFocus = true) {
            const anchor = returnFocus ? this.shiftPopoverAnchor() : null;
            const popover = document.getElementById(POPOVER_ID);
            if (popover?.matches(':popover-open')) popover.hidePopover();
            this.shiftPopoverId = null;
            this.shiftPopoverPos = null;
            anchor?.focus({ preventScroll: true });
        },

        /** Called by the popover's toggle event, also for light dismiss (click outside, Esc). */
        onShiftPopoverToggle(event) {
            if (event.newState !== 'closed') return;
            this.shiftPopoverClosedId = this.shiftPopoverId;
            this.shiftPopoverClosedAt = Date.now();
            this.shiftPopoverId = null;
            this.shiftPopoverPos = null;
        },

        /**
         * Below the box, above it if there is no room; kept inside the viewport. Closes if the box
         * scrolled out of view. The bottom sheet needs no position.
         */
        positionShiftPopover() {
            const popover = document.getElementById(POPOVER_ID);
            const scroller = this.shiftPopoverScroller();
            if (!popover || !scroller || this.shiftPopoverId === null) return;
            const anchor = this.shiftPopoverAnchor();
            if (!anchor) return this.closeShiftPopover(false);
            const anchorRect = anchor.getBoundingClientRect();
            const view = scroller.getBoundingClientRect();
            // The page scrolls vertically: the visible part is the viewport below the sticky toolbar
            const topEdge = Math.max(view.top, this.$refs.planToolbar?.offsetHeight || 0);
            const bottomEdge = Math.min(view.bottom, window.innerHeight);
            const outside = anchorRect.right < view.left || anchorRect.left > view.right
                || anchorRect.bottom < topEdge || anchorRect.top > bottomEdge;
            if (outside) return this.closeShiftPopover(false);
            if (window.matchMedia(SHEET_QUERY).matches) {
                this.shiftPopoverPos = {};
                return;
            }

            const margin = 8;
            const gap = 6;
            const width = popover.offsetWidth;
            const height = popover.offsetHeight;
            const viewportWidth = document.documentElement.clientWidth;
            const left = Math.min(Math.max(anchorRect.left, margin), Math.max(margin, viewportWidth - width - margin));
            let top = anchorRect.bottom + gap;
            if (top + height > window.innerHeight - margin) {
                const above = anchorRect.top - gap - height;
                top = above >= margin ? above : Math.max(margin, window.innerHeight - margin - height);
            }
            this.shiftPopoverPos = { left, top };
        },

        /** Actions that open their own dialog close the popover first, then run. */
        shiftPopoverAction(action, ...args) {
            this.closeShiftPopover(false);
            action.call(this, ...args);
        }
    };
}
