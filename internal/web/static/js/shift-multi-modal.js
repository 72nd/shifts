import { Modal } from './modal.js';
import { serializeDate, serializeDateTime, parseDate, fromInputValue, addMinutes, addDays, daysBetween, formatTime, formatDate } from './datetime.js';
import { parseShiftText, suggestTypes, typeWord, MAX_SHIFTS } from './shift-text-parse.js';

const MAX_PREVIEW = 200; // rows; more than can be created anyway

const emptyResult = () => ({ lines: [], shifts: [], errors: [] });

/**
 * Dialog "Create several shifts": shifts are written as text (syntax: shift-text-parse.js), shown
 * as a live preview and created in one batch request (all or nothing). Opened from ShiftModal,
 * which owns the plan data, the tokens and the success callback (`parent`).
 */
export class ShiftMultiModal extends Modal {
    constructor(parent) {
        super('shift_multi_modal');
        this.parent = parent;
        this.maxShifts = MAX_SHIFTS;
        this.plan = null;
        this.text = '';
        this.type_id = '';
        this.required = 1;
        this.result = emptyResult();
        this.preview = [];
        this.suggestion = null;
        this.failed = [];
        this.busy = false;
    }

    storageKey() {
        return `shiftText:${this.parent.planToken}`;
    }

    /** Opens with the type and number of people of the single-shift dialog; the text is kept per plan. */
    openWith(plan, typeId, required) {
        super.clearError();
        this.plan = plan;
        this.type_id = typeId || '';
        this.required = required;
        this.failed = [];
        this.suggestion = null;
        this.busy = false;
        this.text = localStorage.getItem(this.storageKey()) || '';
        this.parse();
        this.open();
    }

    types() {
        const multilingual = this.plan.is_multilingual;
        const german = multilingual && AlpineI18n.locale === 'de';
        return this.parent.shiftTypes.map((t) => ({
            id: t.id,
            label: german ? t.title_de : t.title_en,
            names: multilingual ? [t.title_de, t.title_en] : [t.title_en]
        }));
    }

    context() {
        const required = parseInt(this.required, 10);
        return {
            startDate: this.plan.start_date,
            endDate: this.plan.end_date,
            boundary: this.parent.planDayBoundary,
            types: this.types(),
            typeId: this.type_id ? parseInt(this.type_id, 10) : null,
            required: required >= 1 || required === -1 ? required : null
        };
    }

    parse() {
        if (!this.plan) return;
        this.failed = [];
        this.result = parseShiftText(this.text, this.context());
        this.preview = this.buildPreview();
    }

    /** The shifts to create, grouped by logical day and sorted by start. */
    buildPreview() {
        const labels = new Map(this.types().map((t) => [t.id, t.label]));
        const existing = new Set(this.parent.shiftTypes.flatMap((t) =>
            (t.shifts || []).map((s) => `${t.id}|${s.start_time}|${s.duration}`)));
        const days = new Map();
        const rows = this.result.shifts
            .map((s, index) => ({ ...s, index, start: fromInputValue(`${s.date}T${s.time}`) }))
            .sort((a, b) => a.start - b.start || a.index - b.index)
            .slice(0, MAX_PREVIEW);
        for (const row of rows) {
            if (!days.has(row.day)) days.set(row.day, []);
            days.get(row.day).push({
                key: row.index,
                times: `${formatTime(row.start)}–${formatTime(addMinutes(row.start, row.duration))}`,
                type: labels.get(row.typeId),
                required: row.required,
                comment: row.comment,
                exists: existing.has(`${row.typeId}|${serializeDateTime(row.start)}|${row.duration}`)
            });
        }
        return [...days].map(([day, shifts]) => ({ day, shifts }));
    }

    dayLabel(day, locale) {
        return formatDate(day, locale, { weekday: 'short', day: 'numeric', month: 'short' });
    }

    get canSubmit() {
        const count = this.result.shifts.length;
        return !this.busy && !this.result.errors.length && count > 0 && count <= MAX_SHIFTS;
    }

    onInput(textarea) {
        localStorage.setItem(this.storageKey(), this.text);
        this.parse();
        this.updateSuggestion(textarea);
    }

    updateSuggestion(textarea) {
        this.suggestion = suggestTypes(textarea.value.slice(0, textarea.selectionStart), this.types());
    }

    /** Completes the shift type being typed. */
    accept(item, textarea) {
        if (!this.suggestion) return;
        const caret = textarea.selectionStart;
        const start = caret - this.suggestion.prefix.length;
        this.text = `${this.text.slice(0, start)}${item.word} ${this.text.slice(caret)}`;
        // Set the field right away, x-model would only do it later and lose the caret
        textarea.value = this.text;
        textarea.focus();
        textarea.setSelectionRange(start + item.word.length + 1, start + item.word.length + 1);
        this.onInput(textarea);
    }

    /** Tab takes the first suggestion; without one it moves the focus as usual. */
    onKeydown(event) {
        if (event.key === 'Tab' && !event.shiftKey && this.suggestion) {
            event.preventDefault();
            this.accept(this.suggestion.items[0], event.target);
        }
    }

    /** Lines for the syntax help, with the days and the first shift type of this plan. */
    examples() {
        if (!this.plan) return [];
        const start = parseDate(this.plan.start_date);
        const days = daysBetween(start, parseDate(this.plan.end_date)) + 1;
        const date = (offset) => {
            const [, month, day] = serializeDate(addDays(start, offset)).split('-');
            return `${+day}.${+month}.`;
        };
        const type = typeWord(this.types()[0]?.label);
        return [
            { key: 'days', code: days > 1 ? `1-${Math.min(days, 3)} 10-14, 14-18` : '1 10-14, 14-18' },
            { key: 'dates', code: days > 1 ? `${date(0)}-${date(1)} 10-12` : `${date(0)} 10-12` },
            { key: 'people', code: '1 10-12 3' },
            { key: 'duration', code: '1 10:30+3:25' },
            { key: 'series', code: '1 10:00 +4h x3 overlap 15m' },
            { key: 'until', code: '1 16:00 +2h until 21:00' },
            { key: 'type', code: `1 10-14 @${type}` },
            { key: 'default', code: `[2 @${type}]` },
            { key: 'comment', code: '1 10-14 | Foyer' }
        ];
    }

    insertLine(line, textarea) {
        this.text = this.text && !this.text.endsWith('\n') ? `${this.text}\n${line}\n` : `${this.text}${line}\n`;
        textarea.value = this.text;
        textarea.focus();
        this.onInput(textarea);
    }

    selectLine(no, textarea) {
        const lines = this.text.split('\n');
        const start = lines.slice(0, no - 1).reduce((n, l) => n + l.length + 1, 0);
        textarea.focus();
        textarea.setSelectionRange(start, start + (lines[no - 1] || '').length);
    }

    async submit() {
        if (!this.canSubmit) return false;
        this.clearError();
        this.failed = [];

        const sent = this.result.shifts;
        const shifts = sent.map((s) => ({
            type_id: s.typeId,
            start_time: serializeDateTime(fromInputValue(`${s.date}T${s.time}`)),
            duration: s.duration,
            required: s.required,
            // One text for both languages of a bilingual plan
            comment_de: this.plan.is_multilingual ? s.comment : '',
            comment_en: s.comment
        }));

        this.busy = true;
        const { data } = await this.sendRequest(
            `/api/plans/${this.parent.planToken}/shifts/batch`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Admin-Token': this.parent.adminToken },
                body: JSON.stringify({ shifts })
            },
            AlpineI18n.t('shift_plans.view.error_creating_shift')
        );
        this.busy = false;
        if (data === null) return false;

        const created = data.created || [];
        if (created.length && this.parent.onSuccess) this.parent.onSuccess(created);

        // Nothing was created (the batch validates everything first): name the lines
        this.failed = (data.failed || []).map((f) => ({ line: sent[f.index]?.line, error: f.error }));
        if (this.failed.length) return false;

        localStorage.removeItem(this.storageKey());
        this.close();
        return true;
    }
}
