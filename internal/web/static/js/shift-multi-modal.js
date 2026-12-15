import { Modal } from './modal.js';
import { serializeDateTime, toInputValue, fromInputValue, addMinutes } from './datetime.js';
import { parseShiftLines } from './shift-multi-parse.js';

const MAX_ROWS = 100; // the batch endpoint takes at most 100 shifts

/**
 * Dialog "Create several shifts": one shift type, a list of rows (date, time, duration,
 * participants), created in one batch request (all or nothing). Opened from ShiftModal,
 * which owns the plan data, the tokens and the success callback (`parent`).
 */
export class ShiftMultiModal extends Modal {
    constructor(parent) {
        super('shift_multi_modal');
        this.parent = parent;
        this.maxRows = MAX_ROWS;
        this.reset();
    }

    reset() {
        super.clearError();
        this.type_id = '';
        this.typeError = '';
        this.rows = [];
        this.pasteOpen = false;
        this.pasteText = '';
        this.pasteError = '';
        this.busy = false;
    }

    /** Opens with the type and first row taken from the single-shift dialog. */
    openWith(typeId, row) {
        this.reset();
        this.type_id = typeId || '';
        this.rows = [this.newRow(row)];
        this.open();
    }

    newRow(values = {}) {
        return { date: '', time: '', duration: 60, required: 1, error: '', errorField: '', ...values };
    }

    /** Date and time of a row as a floating Date, or null while a field is empty. */
    rowStart(row) {
        return row.date && row.time ? fromInputValue(`${row.date}T${row.time}`) : null;
    }

    /** New row after the last one: starts when the last one ends, same duration and participants. */
    addRow() {
        if (this.rows.length >= MAX_ROWS) return;
        const last = this.rows[this.rows.length - 1];
        const start = last ? this.rowStart(last) : null;
        const duration = parseInt(last && last.duration);
        if (last && start && duration >= 1) {
            const [date, time] = toInputValue(addMinutes(start, duration)).split('T');
            this.rows.push(this.newRow({ date, time, duration, required: last.required }));
        } else {
            this.rows.push(this.newRow(last ? { date: last.date, time: last.time, duration: last.duration, required: last.required } : {}));
        }
    }

    /** Identical copy right below the row (parallel shifts). */
    duplicateRow(index) {
        if (this.rows.length >= MAX_ROWS) return;
        this.rows.splice(index + 1, 0, { ...this.rows[index], error: '', errorField: '' });
    }

    removeRow(index) {
        if (this.rows.length > 1) this.rows.splice(index, 1);
    }

    /** Takes the pasted lines over as rows. An untouched single empty row is replaced. */
    applyPaste() {
        const first = this.rows[0];
        const planStart = this.parent.planStartDate;
        const lastRow = this.rows[this.rows.length - 1];
        const ctx = {
            date: (lastRow && lastRow.date) || planStart,
            year: parseInt(String(planStart).slice(0, 4))
        };
        const { rows, badLines } = parseShiftLines(this.pasteText, ctx);

        const room = MAX_ROWS - this.rows.length;
        const take = rows.slice(0, Math.max(room, 0));
        if (take.length) {
            if (this.rows.length === 1 && first && !first.date && !first.time) this.rows = [];
            this.rows.push(...take.map(r => this.newRow(r)));
        }

        const messages = badLines.map(n => AlpineI18n.t('shift_plans.view.multi_error_line', { n }));
        if (rows.length > take.length) messages.push(AlpineI18n.t('shift_plans.view.multi_limit'));
        this.pasteError = messages.join(' ');
        if (!messages.length) {
            this.pasteText = '';
            this.pasteOpen = false;
        } else if (take.length) {
            // Keep only the unreadable lines in the text box so they can be corrected
            const lines = this.pasteText.split(/\r?\n/);
            this.pasteText = badLines.map(n => lines[n - 1]).join('\n');
        }
    }

    /** Whether a field of the row is marked: the field named by the error, or all of them for a server error. */
    bad(row, field) {
        return !!row.error && (!row.errorField || row.errorField === field);
    }

    validate() {
        this.clearError();
        let valid = true;
        this.typeError = '';
        if (!this.type_id) {
            this.typeError = AlpineI18n.t('shift_plans.view.error_shift_type_required');
            valid = false;
        }
        for (const row of this.rows) {
            row.error = '';
            row.errorField = '';
            const required = parseInt(row.required);
            if (!this.rowStart(row)) {
                row.error = AlpineI18n.t('shift_plans.view.error_start_time_required');
                row.errorField = 'start';
            } else if (!(parseInt(row.duration) >= 1)) {
                row.error = AlpineI18n.t('shift_plans.view.error_duration_required');
                row.errorField = 'duration';
            } else if (!(required >= 1 || required === -1)) {
                row.error = AlpineI18n.t('shift_plans.view.error_required_participants_required');
                row.errorField = 'required';
            }
            if (row.error) valid = false;
        }
        return valid;
    }

    async submit() {
        if (this.busy || !this.validate()) return false;

        const shifts = this.rows.map(row => ({
            type_id: parseInt(this.type_id),
            start_time: serializeDateTime(this.rowStart(row)),
            duration: parseInt(row.duration),
            required: parseInt(row.required),
            comment_de: '',
            comment_en: ''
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

        const failed = data.failed || [];
        if (failed.length) {
            // Nothing was created (the batch validates everything first): mark the rows
            for (const f of failed) {
                if (this.rows[f.index]) this.rows[f.index].error = f.error;
            }
            return false;
        }
        this.close();
        return true;
    }
}
