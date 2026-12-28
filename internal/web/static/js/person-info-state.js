// Coordination data of a person, for admins: a click on a name shows it. In timetable and timeline it
// takes the place of the shift in the shift popover, in the lists it has its own popover at the name.
// Mixed into the `shiftPlanView` Alpine component (see composeView in shift-plan-view.js).
//
// Rendering lives in templates/partials/person-popover.html.

import { personLines } from './field-values.js';
import { buildModel, shiftCounts } from './coordinate/model.js';
import { personKey } from './stats/compute.js';
import { popoverPosition } from './popover-position.js';

const POPOVER_ID = 'person_popover';
const REOPEN_GUARD_MS = 300;

/** Returns a fresh object per component: state must not be shared between instances. */
export function personInfoState() {
    let anchor = null; // name the popover hangs at
    let request = 0; // only the answer to the latest request counts
    let closedAnchor = null;
    let closedAt = 0;

    return {
        personInfo: null, // { name, loading, error, lines }; only one popover is open at a time
        shiftPersonId: null, // participant shown in the shift popover instead of the shift
        personPopoverOpen: false,
        personPopoverPos: null,
        personLevels: new Map(), // person key -> index of the experience level (admins only)

        initPersonPopover() {
            const follow = () => this.personPopoverOpen && this.positionPersonPopover();
            document.addEventListener('scroll', follow, { passive: true, capture: true });
            window.addEventListener('resize', follow);
        },

        /** Without coordination there is nothing stored about a person. */
        get canShowPerson() {
            return this.isAdmin && !!this.plan?.coordination_enabled;
        },

        /** Loads who has which experience level, for the marks at the names. */
        async loadPersonLevels() {
            const fieldId = this.plan?.experience_field_id;
            const options = this.experienceOptions();
            if (!this.canShowPerson || !options.length) {
                this.personLevels = new Map();
                return;
            }
            try {
                const response = await fetch(`/api/plans/${this.planToken}/people`, { headers: { 'X-Admin-Token': this.adminToken } });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const levels = new Map();
                for (const person of await response.json()) {
                    const level = options.findIndex(o => o.id === person.values?.[fieldId]);
                    if (level >= 0) levels.set(personKey(person.name), level);
                }
                this.personLevels = levels;
            } catch (e) {
                console.error('Error loading experience levels:', e);
            }
        },

        /** { share: filled part of the mark (0..1), label } or null if no level is known. */
        levelMark(name) {
            if (!this.canShowPerson || !this.personLevels.size) return null;
            const options = this.experienceOptions();
            const level = this.personLevels.get(personKey(name));
            if (level === undefined || !options[level]) return null;
            const field = this.plan.fields.find(f => f.id === this.plan.experience_field_id);
            return {
                share: options.length > 1 ? level / (options.length - 1) : 1,
                label: `${this.fieldLabel(field)}: ${this.optionLabel(options[level])}`,
            };
        },

        /** The dialog of the person on the coordination page. */
        personEditUrl(name) {
            return `/plans/${this.planToken}/coordinate?tab=people&person=${encodeURIComponent(personKey(name))}`;
        },

        async loadPersonInfo(name, shiftId) {
            const current = ++request;
            this.personInfo = { name, loading: true, error: false, lines: [] };
            let result;
            try {
                const response = await fetch(`/api/plans/${this.planToken}/people`, { headers: { 'X-Admin-Token': this.adminToken } });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const key = personKey(name);
                const person = (await response.json()).find(p => personKey(p.name) === key);
                result = { error: false, person };
            } catch (e) {
                console.error('Error loading person:', e);
                result = { error: true };
            }
            if (current !== request) return;
            const stored = result.person
                ? personLines(this.plan, result.person, this.$locale(), key => this.$t(`coord.${key}`))
                : [];
            const { hours, counts } = result.error ? { hours: [], counts: [] } : this.personShiftData(name, shiftId);
            const lines = [...hours, ...stored];
            this.personInfo = { name, loading: false, error: result.error, lines, counts };
        },

        /**
         * Fixed / signed up hours and the shift numbers seen from the shift the name was clicked in, by the
         * rules of the coordination; nothing for a person without entries.
         */
        personShiftData(name, shiftId) {
            const model = buildModel(this.plan, this.shiftTypes, []);
            const person = model.persons.get(personKey(name));
            if (!person) return { hours: [], counts: [] };
            const fmt = new Intl.NumberFormat(this.$locale(), { maximumFractionDigits: 1 });
            const shift = model.shifts.get(shiftId);
            return {
                hours: [{
                    id: 'hours',
                    label: this.$t('coord.hours_fixed_signed_label'),
                    value: this.$t('coord.hours_fixed_signed', { fixed: fmt.format(person.hours), signed: fmt.format(person.signedHours) }),
                }],
                counts: shift ? shiftCounts(person, shift).map(c => ({
                    ...c,
                    label: c.id === 'type' ? this.typeTitle(shift.type) : this.$t('coord.counts_all_types'),
                })) : [],
            };
        },

        // --- Inside the shift popover (timetable, timeline) ---

        async showShiftPerson(participant) {
            this.shiftPersonId = participant.id;
            this.afterPopoverFlip('shift_popover', '[data-person-title]');
            await this.loadPersonInfo(participant.name, this.shiftPopoverShift?.id);
            this.$nextTick(() => this.positionShiftPopover());
        },

        leaveShiftPerson() {
            const id = this.shiftPersonId;
            this.shiftPersonId = null;
            this.afterPopoverFlip('shift_popover', `[data-person-chip="${id}"]`);
        },

        // --- Own popover (grouped and chronological list) ---

        async openPersonPopover(participant, element, shiftId) {
            // A click on the open name first dismisses the popover (light dismiss); do not reopen it
            if (element === closedAnchor && Date.now() - closedAt < REOPEN_GUARD_MS) return;
            const popover = document.getElementById(POPOVER_ID);
            if (!popover) return;
            anchor = element;
            this.personPopoverOpen = true;
            this.personPopoverPos = null; // hidden until measured
            const loading = this.loadPersonInfo(participant.name, shiftId);
            if (!popover.matches(':popover-open')) popover.showPopover();
            this.$nextTick(() => {
                this.positionPersonPopover();
                popover.focus({ preventScroll: true });
            });
            await loading;
            this.$nextTick(() => this.positionPersonPopover());
        },

        positionPersonPopover() {
            const popover = document.getElementById(POPOVER_ID);
            if (!popover || !this.personPopoverOpen) return;
            const box = anchor?.getBoundingClientRect();
            // The name is gone (view changed, person removed) or scrolled away
            if (!anchor?.isConnected || !box.height || box.bottom < (this.$refs.planToolbar?.offsetHeight || 0) || box.top > window.innerHeight) {
                return this.closePersonPopover(false);
            }
            this.personPopoverPos = popoverPosition(popover, anchor, this.personPopoverPos?.side);
        },

        closePersonPopover(returnFocus = true) {
            const element = anchor;
            const popover = document.getElementById(POPOVER_ID);
            if (popover?.matches(':popover-open')) popover.hidePopover();
            this.personPopoverOpen = false;
            this.personPopoverPos = null;
            if (returnFocus && element?.isConnected) element.focus({ preventScroll: true });
        },

        onPersonPopoverToggle(event) {
            if (event.newState !== 'closed') return;
            closedAnchor = anchor;
            closedAt = Date.now();
            this.personPopoverOpen = false;
            this.personPopoverPos = null;
        },
    };
}
