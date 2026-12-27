// Mode "Change shifts" ("Schichten ändern") of the chronological view, mixed into the `shiftPlanView` Alpine component
// (see composeView in shift-plan-view.js): every shift gets a short text field for its change (syntax:
// shift-edit-parse.js). The fields are a draft, kept per plan in localStorage; the results below them are derived from
// the draft and the saved shifts, so a realtime update just recomputes them. "Save" writes all changes in one batch
// request and the deletions in a second one. Rendering: partials/shift-edit-view.html and shift-edit-bar.html.
//
// It relies on the host for `plan`, `shiftTypes`, `planToken`, `adminToken`, `isAdmin`, `viewMode`, `showViewMode`,
// `chronoDays`, `filterManager`, `refreshData`, `findShift`, `typeTitle`, `typeOfShift` and the timeline edit mode.
import { Modal } from './modal.js';
import { parseDateTime, serializeDateTime, addMinutes, formatTime, formatDate, dateKey, logicalDay, nowInZone } from './datetime.js';
import { parseBoundaryTime } from './timetable-view-layout.js';
import { mergeNeeds } from './exp-needs.js';
import { suggestTypes, MAX_COMMENT } from './shift-text-parse.js';
import { parseShiftChange, applyShiftChange, shiftEditWarnings } from './shift-edit-parse.js';

const BATCH_SIZE = 100; // limit of the batch endpoints
const FIELDS = ['type_id', 'start_time', 'duration', 'required', 'comment_de', 'comment_en'];
const INPUT = '[data-edit-input]:not(:disabled)';

const fieldValue = (shift, key) => (key.startsWith('comment') ? shift[key] || '' : shift[key]);
// The server stores texts HTML-escaped and trimmed
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#34;': '"', '&#39;': "'" };
const unescapeText = text => String(text || '').replace(/&(amp|lt|gt|#34|#39);/g, entity => ENTITIES[entity]);
const sameValue = (a, b) => (typeof a === 'string' ? unescapeText(a).trim() === unescapeText(b).trim() : a === b);
const signature = shift => JSON.stringify(FIELDS.map(key => fieldValue(shift, key)));
const emptyModel = () => ({ rows: new Map(), warnings: new Map() });

/** Returns a fresh object per component: state must not be shared between instances. */
export function shiftEditState() {
    let previousView = null;
    let pendingView = null; // view to open once the changes are discarded
    let missedScope = null; // realtime reload that arrived while saving
    let cleanup = null; // removes the listeners of the mode

    return {
        shiftEditOn: false,
        shiftEditDraft: {}, // shift id -> { text, delete, base: signature of the shift when first edited }
        shiftEditModel: emptyModel(), // results per drafted shift, rebuilt by initShiftEdit
        shiftEditChangedOnly: false,
        shiftEditFocusId: null,
        shiftEditSuggestion: null, // { id, prefix, items }
        shiftEditNotice: '',
        shiftEditDone: null, // { changed, deleted, undo: [] } after saving, until the next input
        shiftEditSaving: false,
        shiftEditDayKey: null,
        shiftEditSaveError: new Modal('shift_edit_save_modal'),
        shiftEditError: new Modal('shift_edit_error'), // in the bar, when saving without the dialog

        initShiftEdit() {
            Alpine.effect(() => {
                if (this.shiftEditOn) this.shiftEditModel = this.buildShiftEditModel();
            });
        },

        // --- Mode ---

        startShiftEdit() {
            if (this.shiftEditOn || !this.isAdmin) return;
            // Never both edit modes at once
            if (this.timelineEditOn) {
                this.flushTimelineKeys();
                if (this.timelineChangeCount) return this.cancelTimelineEdit('shift-edit');
                this.endTimelineEdit();
            }
            if (this.viewHintOpen) this.dismissViewHint();
            previousView = this.viewMode;
            this.shiftEditDraft = this.loadShiftEditDraft();
            this.shiftEditNotice = '';
            this.shiftEditDone = null;
            this.shiftEditChangedOnly = false;
            this.shiftEditFocusId = null;
            this.shiftEditSuggestion = null;
            this.shiftEditError.clearError();
            this.pruneShiftEditDraft();
            this.shiftEditOn = true;
            this.showViewMode('chrono');
            this.listenShiftEdit();
            this.$nextTick(() => this.scrollShiftEditToNow());
        },

        listenShiftEdit() {
            const unload = event => { if (this.shiftEditChangeCount) event.preventDefault(); };
            const scroll = () => this.updateShiftEditDay();
            // The bar stays above the on-screen keyboard (position: fixed alone ends up behind it on iOS)
            const viewport = window.visualViewport;
            const keyboard = () => {
                const hidden = Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop);
                document.documentElement.style.setProperty('--keyboard-h', `${hidden}px`);
            };
            window.addEventListener('beforeunload', unload);
            window.addEventListener('scroll', scroll, { passive: true });
            viewport?.addEventListener('resize', keyboard);
            viewport?.addEventListener('scroll', keyboard);
            cleanup = () => {
                window.removeEventListener('beforeunload', unload);
                window.removeEventListener('scroll', scroll);
                viewport?.removeEventListener('resize', keyboard);
                viewport?.removeEventListener('scroll', keyboard);
                document.documentElement.style.removeProperty('--keyboard-h');
                document.body.style.paddingBottom = '';
            };
        },

        /** The page keeps room below the fixed bar, whatever its height is. */
        trackShiftEditBar(el) {
            new ResizeObserver(() => {
                if (this.shiftEditOn) document.body.style.paddingBottom = `${el.offsetHeight}px`;
            }).observe(el);
        },

        /** Leaves the mode; the stored draft stays. `restore`: go back to the view the mode was opened from. */
        endShiftEdit(restore = true) {
            if (!this.shiftEditOn) return;
            cleanup?.();
            document.getElementById('shift_edit_save_modal')?.close();
            document.getElementById('shift_edit_discard_modal')?.close();
            this.shiftEditOn = false;
            this.shiftEditDraft = {};
            this.shiftEditModel = emptyModel();
            this.shiftEditDone = null;
            this.shiftEditFocusId = null;
            if (restore && previousView) this.showViewMode(previousView);
        },

        /** "Cancel": asks only if there is something to lose. `view`: the view to open instead of the previous one. */
        cancelShiftEdit(view = null) {
            pendingView = view;
            if (this.shiftEditChangeCount) document.getElementById('shift_edit_discard_modal').showModal();
            else this.discardShiftEdit();
        },

        discardShiftEdit() {
            const view = pendingView;
            pendingView = null;
            this.shiftEditDraft = {};
            this.storeShiftEditDraft();
            this.endShiftEdit(!view);
            if (view) this.setViewMode(view);
        },

        // --- Draft ---

        shiftEditStorageKey() {
            return `shift_edit_draft_${this.planToken}`;
        },

        loadShiftEditDraft() {
            try {
                const stored = JSON.parse(localStorage.getItem(this.shiftEditStorageKey()) || '{}');
                return stored && typeof stored === 'object' ? stored : {};
            } catch (e) {
                return {}; // storage blocked or broken: start empty
            }
        },

        storeShiftEditDraft() {
            try {
                if (Object.keys(this.shiftEditDraft).length) {
                    localStorage.setItem(this.shiftEditStorageKey(), JSON.stringify(this.shiftEditDraft));
                } else {
                    localStorage.removeItem(this.shiftEditStorageKey());
                }
            } catch (e) { /* not persisted */ }
        },

        /** Drops entries of shifts that no longer exist and says so. */
        pruneShiftEditDraft() {
            const gone = Object.keys(this.shiftEditDraft).filter(id => !this.findShift(Number(id)));
            if (!gone.length) return;
            const draft = { ...this.shiftEditDraft };
            gone.forEach(id => delete draft[id]);
            this.shiftEditDraft = draft;
            this.storeShiftEditDraft();
            this.shiftEditNotice = this.shiftEditCountText('edit_deleted_meanwhile', gone.length);
        },

        setShiftEditEntry(shift, patch) {
            const entry = { text: '', delete: false, base: signature(shift), ...this.shiftEditDraft[shift.id], ...patch };
            const draft = { ...this.shiftEditDraft };
            if (entry.text || entry.delete) draft[shift.id] = entry;
            else delete draft[shift.id];
            this.shiftEditDraft = draft;
            this.shiftEditDone = null;
            this.shiftEditNotice = '';
            this.shiftEditError.clearError();
            this.storeShiftEditDraft();
        },

        shiftEditText(id) {
            return this.shiftEditDraft[id]?.text || '';
        },

        isShiftEditDeleted(id) {
            return Boolean(this.shiftEditDraft[id]?.delete);
        },

        toggleShiftEditDelete(shift) {
            this.shiftEditSuggestion = null;
            this.setShiftEditEntry(shift, { delete: !this.isShiftEditDeleted(shift.id) });
        },

        isShiftEditStale(shift) {
            const entry = this.shiftEditDraft[shift.id];
            return Boolean(entry) && entry.base !== signature(shift);
        },

        // --- Results ---

        shiftEditTypes() {
            const multilingual = this.plan.is_multilingual;
            return this.shiftTypes.map(type => ({
                id: type.id,
                label: this.typeTitle(type),
                names: multilingual ? [type.title_de, type.title_en] : [type.title_en]
            }));
        },

        /** Parses and applies every drafted change to the saved shifts, and checks them all together. */
        buildShiftEditModel() {
            const draft = this.shiftEditDraft;
            const types = this.shiftEditTypes();
            const context = {
                types,
                startDate: String(this.plan.start_date).slice(0, 10),
                endDate: String(this.plan.end_date).slice(0, 10),
                boundary: parseBoundaryTime(this.plan.day_boundary_time || '00:00'),
                multilingual: this.plan.is_multilingual
            };
            const rows = new Map();
            const after = new Map();
            const deleted = new Set();
            for (const type of this.shiftTypes) {
                for (const shift of type.shifts || []) {
                    const entry = draft[shift.id];
                    if (!entry) continue;
                    if (entry.delete) {
                        deleted.add(shift.id);
                        rows.set(shift.id, { shift, delete: true, changed: true, errors: [], fields: {}, after: null });
                        continue;
                    }
                    const { change, errors } = parseShiftChange(entry.text, context);
                    let result = { after: null, fields: {}, errors };
                    if (change) {
                        // Needs follow the type the shift is moved to; its own overrides stay
                        const target = this.shiftTypes.find(t => t.id === change.typeId) || type;
                        const needs = mergeNeeds(target.exp_needs, shift.exp_needs);
                        result = applyShiftChange(shift, change, {
                            ...context, expNeeds: needs.reduce((sum, need) => sum + need.count, 0)
                        });
                    }
                    const changed = result.errors.length > 0 || Object.keys(result.fields).length > 0;
                    rows.set(shift.id, { shift, delete: false, changed, ...result });
                    if (changed && !result.errors.length) after.set(shift.id, result.after);
                }
            }
            return { rows, warnings: shiftEditWarnings(this.shiftTypes, after, deleted) };
        },

        shiftEditRow(id) {
            return this.shiftEditModel.rows.get(id);
        },

        shiftEditErrors(id) {
            return this.shiftEditRow(id)?.errors || [];
        },

        shiftEditWarningList(id) {
            return this.shiftEditModel.warnings.get(id) || [];
        },

        get shiftEditChanged() {
            return [...this.shiftEditModel.rows.values()].filter(row => row.changed);
        },

        get shiftEditChangeCount() {
            return this.shiftEditChanged.length;
        },

        get shiftEditDeleteCount() {
            return this.shiftEditChanged.filter(row => row.delete).length;
        },

        get shiftEditErrorCount() {
            return this.shiftEditChanged.filter(row => row.errors.length).length;
        },

        get shiftEditTooMany() {
            const deletes = this.shiftEditDeleteCount;
            return deletes > BATCH_SIZE || this.shiftEditChangeCount - deletes > BATCH_SIZE;
        },

        get shiftEditCanSave() {
            return !this.shiftEditSaving && this.shiftEditChangeCount > 0 && !this.shiftEditErrorCount && !this.shiftEditTooMany;
        },

        /** Changes of shifts that the filters hide. */
        get shiftEditHiddenCount() {
            const shown = new Set(this.chronoDays.flatMap(day => day.shifts.map(shift => shift.id)));
            return this.shiftEditChanged.filter(row => !shown.has(row.shift.id)).length;
        },

        get shiftEditDays() {
            if (!this.shiftEditChangedOnly) return this.chronoDays;
            // The focused row stays, or emptying its field would remove it under the cursor
            const keep = shift => shift.id === this.shiftEditFocusId
                || this.shiftEditRow(shift.id)?.changed;
            return this.chronoDays
                .map(day => ({ date: day.date, shifts: day.shifts.filter(keep) }))
                .filter(day => day.shifts.length);
        },

        // --- Texts ---

        /** "key" or "key_one" with the count. */
        shiftEditCountText(key, count) {
            return this.$t(`shift_plans.view.${key}${count === 1 ? '_one' : ''}`, { count });
        },

        shiftEditBarText() {
            const text = this.shiftEditCountText('edit_changes', this.shiftEditChangeCount);
            const hidden = this.shiftEditHiddenCount;
            return hidden ? `${text}, ${this.$t('shift_plans.view.edit_hidden', { count: hidden })}` : text;
        },

        shiftEditDoneText() {
            const { changed, deleted, undone } = this.shiftEditDone;
            if (undone) return this.shiftEditCountText('edit_undone', changed);
            return [
                changed ? this.shiftEditCountText('edit_done', changed) : '',
                deleted ? this.shiftEditCountText('edit_done_deleted', deleted) : ''
            ].filter(Boolean).join(' ');
        },

        shiftEditErrorText(error) {
            const params = { max: MAX_COMMENT, ...error.params };
            if (params.day) params.day = formatDate(params.day, this.$locale(), { weekday: 'short', day: 'numeric', month: 'short' });
            if (params.what) params.what = this.$t(`shift_plans.view.edit_what_${params.what}`);
            return this.$t(`shift_plans.view.edit_error_${error.code}`, params);
        },

        shiftEditWarningText(warning) {
            const params = { ...warning.params };
            if (params.otherId !== undefined) {
                const other = this.shiftEditRow(params.otherId)?.after || this.findShift(params.otherId);
                params.other = other ? `${this.typeTitle(this.typeOfShift(other))} ${this.shiftEditTime(other)}` : '';
            }
            return this.$t(`shift_plans.view.edit_warning_${warning.code}`, params);
        },

        shiftEditTime(value, withDay = false) {
            const start = parseDateTime(value.start_time);
            if (!start) return '';
            const locale = this.$locale();
            const time = `${formatTime(start, locale)}–${formatTime(addMinutes(start, value.duration), locale)}`;
            if (!withDay) return time;
            return `${formatDate(start, locale, { weekday: 'short', day: 'numeric', month: 'numeric' })} ${time}`;
        },

        shiftEditPlaces(required) {
            if (required === -1) return this.$t('shift_plans.view.edit_unlimited');
            if (required === 0) return this.$t('shift_plans.view.edit_placeholder_shift');
            return this.shiftEditCountText('edit_places', required);
        },

        /** The new values of a changed shift as short texts, one per changed property. */
        shiftEditParts(id) {
            const row = this.shiftEditRow(id);
            if (!row || row.delete || row.errors.length) return [];
            const { shift, after, fields } = row;
            const parts = [];
            if ('start_time' in fields || 'duration' in fields) {
                const next = { start_time: after.start_time, duration: after.duration };
                const boundary = parseBoundaryTime(this.plan.day_boundary_time || '00:00');
                const day = value => dateKey(logicalDay(parseDateTime(value), boundary));
                parts.push({ key: 'time', text: this.shiftEditTime(next, day(next.start_time) !== day(shift.start_time)) });
            }
            if ('required' in fields) parts.push({ key: 'required', text: this.shiftEditPlaces(after.required) });
            if ('type_id' in fields) parts.push({ key: 'type', text: `@${this.typeTitle(this.typeOfShift(after))}` });
            if ('comment_de' in fields || 'comment_en' in fields) {
                const key = this.plan.is_multilingual && this.$locale() === 'de' ? 'comment_de' : 'comment_en';
                const comment = unescapeText(after[key]);
                const old = unescapeText(shift[key]);
                // After "|+" only the new paragraph: behind a long comment it would be cut off
                const added = old && comment.startsWith(`${old}\n\n`) ? comment.slice(old.length + 2) : '';
                let text = this.$t('shift_plans.view.edit_note_removed');
                if (added) text = this.$t('shift_plans.view.edit_note_added', { text: added });
                else if (comment) text = this.$t('shift_plans.view.edit_note', { text: comment });
                parts.push({ key: 'comment', text });
            }
            return parts;
        },

        /** Lines of the summary dialog. */
        get shiftEditSummary() {
            return this.shiftEditChanged.filter(row => !row.errors.length).map(row => {
                const { shift } = row;
                return {
                    id: shift.id,
                    delete: row.delete,
                    title: this.typeTitle(this.typeOfShift(shift)),
                    from: this.shiftEditTime(shift, true),
                    parts: this.shiftEditParts(shift.id),
                    warnings: this.shiftEditWarningList(shift.id),
                    count: shift.participants?.length || 0
                };
            });
        },

        get shiftEditLostSignups() {
            return this.shiftEditChanged.filter(row => row.delete)
                .reduce((sum, row) => sum + (row.shift.participants?.length || 0), 0);
        },

        // --- Fields ---

        shiftEditInput(shift, input) {
            this.setShiftEditEntry(shift, { text: input.value });
            this.updateShiftEditSuggestion(shift.id, input);
        },

        updateShiftEditSuggestion(id, input) {
            const found = suggestTypes(input.value.slice(0, input.selectionStart), this.shiftEditTypes());
            this.shiftEditSuggestion = found && { id, ...found };
        },

        shiftEditFocus(shift, input) {
            this.shiftEditFocusId = shift.id;
            this.updateShiftEditSuggestion(shift.id, input);
        },

        /** The quick buttons and suggestions stay while the focus moves into them. */
        shiftEditBlur(event) {
            if (event.relatedTarget?.closest?.('[data-edit-helper]')) return;
            this.shiftEditFocusId = null;
            this.shiftEditSuggestion = null;
        },

        shiftEditFieldOf(id) {
            return document.querySelector(`[data-edit-input="${id}"]`);
        },

        /** Writes a new text into a field and puts the caret there (x-bind alone would be too late for the caret). */
        writeShiftEditField(shift, input, text, caret = text.length) {
            input.value = text;
            input.focus();
            input.setSelectionRange(caret, caret);
            this.shiftEditInput(shift, input);
        },

        acceptShiftEditType(shift, item) {
            const input = this.shiftEditFieldOf(shift.id);
            if (!input || !this.shiftEditSuggestion) return;
            const caret = input.selectionStart;
            const start = caret - this.shiftEditSuggestion.prefix.length;
            const text = `${input.value.slice(0, start)}${item.word} ${input.value.slice(caret).trimStart()}`;
            this.writeShiftEditField(shift, input, text, start + item.word.length + 1);
        },

        /** Adds a building block to the focused field, before a comment (which takes the rest of the text). */
        insertShiftEditToken(token) {
            const shift = this.findShift(this.shiftEditFocusId);
            const input = shift && this.shiftEditFieldOf(shift.id);
            if (!input || this.shiftEditSaving) return;
            const text = input.value;
            const pipe = text.indexOf('|');
            if (token === '|+') {
                if (pipe >= 0) return input.focus();
                return this.writeShiftEditField(shift, input, `${text.trimEnd()} |+ `.trimStart());
            }
            // A second tap on a move or on people replaces the first one; "end +15m" keeps its own value
            const kind = [/(?<!(?:beginn|start|anfang|ende|end)\s*)(?<!\S)[+-]\d+[mhd](?!\S)/i, /(?<!\S)[+-]\d+p(?!\S)/i]
                .find(pattern => pattern.test(token));
            let head = (pipe < 0 ? text : text.slice(0, pipe)).trimEnd();
            if (kind) head = head.replace(kind, '').replace(/\s{2,}/g, ' ').trim();
            const start = head ? `${head} ${token}` : token;
            const next = pipe < 0 ? start : `${start} ${text.slice(pipe)}`;
            this.writeShiftEditField(shift, input, next, start.length);
        },

        shiftEditKeydown(shift, event) {
            const input = event.target;
            if (event.isComposing) return;
            if (event.key === 'Tab' && !event.shiftKey && this.shiftEditSuggestion) {
                event.preventDefault();
                this.acceptShiftEditType(shift, this.shiftEditSuggestion.items[0]);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (input.value) this.writeShiftEditField(shift, input, '');
                else this.cancelShiftEdit();
            } else if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
                return;
            } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
                event.preventDefault();
                this.focusShiftEditNeighbour(input, 1);
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                this.focusShiftEditNeighbour(input, -1);
            }
        },

        focusShiftEditNeighbour(input, step) {
            const fields = [...document.querySelectorAll(INPUT)];
            const next = fields[fields.indexOf(input) + step];
            if (!next) return;
            next.focus();
            next.scrollIntoView({ block: 'nearest' });
        },

        /** Ctrl/Cmd+Enter anywhere in the mode saves. */
        shiftEditShortcut(event) {
            if (!this.shiftEditOn || event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
            if (document.querySelector('dialog[open]')) return;
            event.preventDefault();
            this.saveShiftEdit();
        },

        /** Focuses the first change that cannot be saved, clearing the filters if they hide it. */
        jumpToShiftEditError() {
            const ids = new Set(this.shiftEditChanged.filter(row => row.errors.length).map(row => row.shift.id));
            const first = () => [...document.querySelectorAll(INPUT)].find(input => ids.has(Number(input.dataset.editInput)));
            const show = () => {
                const input = first();
                input?.scrollIntoView({ block: 'center' });
                input?.focus({ preventScroll: true });
            };
            if (first()) return show();
            this.filterManager.clearFilters();
            this.$nextTick(show);
        },

        /** Remembers the focused field over a reload that may move its row (moving an element blurs it). */
        keepShiftEditFocus() {
            const input = document.activeElement;
            if (!this.shiftEditOn || !input?.dataset?.editInput) return;
            const { editInput: id } = input.dataset;
            const { selectionStart, selectionEnd } = input;
            this.$nextTick(() => {
                const field = this.shiftEditFieldOf(id);
                if (!field || document.activeElement === field) return;
                field.focus({ preventScroll: true });
                field.setSelectionRange(selectionStart, selectionEnd);
            });
        },

        // --- Days ---

        shiftEditSticky() {
            return (this.$refs.planToolbar?.offsetHeight || 0) + (this.$refs.shiftEditDayBar?.offsetHeight || 0);
        },

        goToShiftEditDay(key) {
            const sections = [...document.querySelectorAll('[data-edit-day]')];
            const section = sections.find(el => el.dataset.editDay >= key) || sections.at(-1);
            if (!section) return;
            const top = window.scrollY + section.getBoundingClientRect().top - this.shiftEditSticky();
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
        },

        updateShiftEditDay() {
            const sections = [...document.querySelectorAll('[data-edit-day]')];
            if (!sections.length) return;
            const line = this.shiftEditSticky() + 20;
            const current = sections.findLast(el => el.getBoundingClientRect().top <= line) || sections[0];
            this.shiftEditDayKey = current.dataset.editDay;
        },

        /** While the event is on, the list opens at the first shift that is not over yet. */
        scrollShiftEditToNow() {
            const now = this.plan?.time_zone && nowInZone(this.plan.time_zone);
            const shifts = this.chronoDays.flatMap(day => day.shifts);
            const running = now && shifts.findIndex(s => addMinutes(parseDateTime(s.start_time), s.duration) > now);
            const row = running > 0 && document.querySelector(`[data-edit-row="${shifts[running].id}"]`);
            if (row) {
                const sticky = this.shiftEditSticky();
                const top = window.scrollY + row.getBoundingClientRect().top - sticky - (window.innerHeight - sticky) * 0.25;
                window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
            } else {
                window.scrollTo({ top: 0, behavior: 'auto' });
            }
            this.updateShiftEditDay();
        },

        // --- Saving ---

        /** "Save": asks first if people are signed up for a changed shift or something is deleted. */
        saveShiftEdit() {
            // The model follows the draft with a delay; saving must see the last keystroke
            this.shiftEditModel = this.buildShiftEditModel();
            if (!this.shiftEditCanSave) return;
            this.shiftEditError.clearError();
            this.shiftEditSaveError.clearError();
            const ask = this.shiftEditChanged.some(row => row.delete || row.shift.participants?.length);
            if (ask) document.getElementById('shift_edit_save_modal').showModal();
            else this.writeShiftEdit(this.shiftEditError);
        },

        /** The reload is done once, after saving: a change applied to its own result would show twice. */
        deferShiftEditReload(scope) {
            if (scope === 'plan' || !missedScope) missedScope = scope;
        },

        async writeShiftEdit(errorTarget) {
            if (this.shiftEditSaving) return;
            this.shiftEditModel = this.buildShiftEditModel();
            if (!this.shiftEditCanSave) return document.getElementById('shift_edit_save_modal')?.close();
            this.shiftEditSaving = true;
            this.shiftEditNotice = '';
            errorTarget.clearError();

            const changes = this.shiftEditChanged.filter(row => !row.delete);
            const items = changes.map(row => ({ id: row.shift.id, ...row.fields }));
            const undo = changes.map(row => ({
                id: row.shift.id,
                sent: row.fields,
                before: Object.fromEntries(Object.keys(row.fields).map(key => [key, fieldValue(row.shift, key)]))
            }));
            const ids = this.shiftEditChanged.filter(row => row.delete).map(row => row.shift.id);
            const done = { changed: 0, deleted: 0, undo: [] };
            try {
                if (items.length) {
                    if (!await this.sendShiftBatch('PUT', { shifts: items }, errorTarget, 'edit_not_saved')) return;
                    done.changed = items.length;
                    done.undo = undo;
                    this.dropShiftEditEntries(items.map(item => item.id));
                }
                if (ids.length) {
                    const title = items.length ? 'edit_delete_failed' : 'edit_not_saved';
                    if (!await this.sendShiftBatch('DELETE', { shift_ids: ids }, errorTarget, title)) {
                        // The changes are saved: say so, the delete marks stay
                        if (done.changed) {
                            missedScope ||= 'shifts';
                            this.shiftEditDone = done;
                        }
                        return;
                    }
                    done.deleted = ids.length;
                    this.dropShiftEditEntries(ids);
                }
                missedScope ||= 'shifts';
                this.shiftEditDone = done;
                document.getElementById('shift_edit_save_modal')?.close();
            } finally {
                await this.reloadAfterShiftEdit();
            }
        },

        dropShiftEditEntries(ids) {
            const draft = { ...this.shiftEditDraft };
            ids.forEach(id => delete draft[id]);
            this.shiftEditDraft = draft;
            this.storeShiftEditDraft();
        },

        async reloadAfterShiftEdit() {
            const scope = missedScope;
            missedScope = null;
            try {
                if (scope) {
                    this.shiftEditSaving = false;
                    await this.refreshData(scope === 'plan' ? 'plan' : 'shifts');
                }
            } catch (error) {
                console.error('Error reloading after saving:', error);
                this.shiftEditNotice = this.$t('shift_plans.view.edit_reload_failed');
            } finally {
                this.shiftEditSaving = false;
            }
        },

        /** One batch request. A response with failed items means that nothing of it was saved. */
        async sendShiftBatch(method, body, errorTarget, titleKey) {
            const title = this.$t(`shift_plans.view.${titleKey}`);
            const { data } = await errorTarget.sendRequest(`/api/plans/${this.planToken}/shifts/batch`, {
                method,
                headers: { 'Content-Type': 'application/json', 'X-Admin-Token': this.adminToken },
                body: JSON.stringify(body)
            }, title);
            if (data !== null && !data.failed?.length) return true;
            if (data !== null) {
                errorTarget.setServerError(title, { message: data.failed.map(f => f.error).join(', '), body: data });
            }
            // The heading stays ours; the server's reason goes below it
            const reason = errorTarget.errorDetails.error?.message;
            errorTarget.errorTitle = reason && reason !== title ? `${title} ${reason}` : title;
            return false;
        },

        /** Sends back the old values; shifts someone else changed in the meantime stay as they are. */
        async undoShiftEdit() {
            const undo = this.shiftEditDone?.undo || [];
            if (!undo.length || this.shiftEditSaving) return;
            this.shiftEditSaving = true;
            this.shiftEditError.clearError();
            const skipped = [];
            const items = [];
            for (const { id, sent, before } of undo) {
                const shift = this.findShift(id);
                if (shift && Object.keys(sent).every(key => sameValue(fieldValue(shift, key), sent[key]))) {
                    items.push({ id, ...before });
                } else {
                    skipped.push(shift ? `${this.typeTitle(this.typeOfShift(shift))} ${this.shiftEditTime(shift, true)}` : null);
                }
            }
            try {
                if (items.length) {
                    if (!await this.sendShiftBatch('PUT', { shifts: items }, this.shiftEditError, 'edit_not_saved')) return;
                    missedScope ||= 'shifts';
                }
                this.shiftEditDone = { changed: items.length, undone: true, undo: [] };
                if (skipped.length) {
                    this.shiftEditNotice = this.$t('shift_plans.view.edit_undo_skipped', {
                        names: skipped.map(name => name ?? this.$t('shift_plans.view.edit_undo_deleted')).join(', ')
                    });
                }
            } finally {
                const notice = this.shiftEditNotice;
                await this.reloadAfterShiftEdit();
                this.shiftEditNotice ||= notice;
            }
        }
    };
}
