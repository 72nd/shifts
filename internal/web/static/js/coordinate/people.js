/**
 * People tab: list, person dialog and import (prj/coordination-plan.md, 9.3).
 *
 * The list only filters and formats what the model provides. The dialogs call the people API
 * through the page ($data of the page scope is passed in as `page`), so the nested components do
 * not rely on `this` reaching the parent scope.
 */
import { toInputValue, fromInputValue, serializeDateTime } from '../datetime.js';
import { personKey } from '../stats/compute.js';
import {
    MAX_PEOPLE, decodeText, parseTable, splitHeader, guessMapping, convertRows, changesPerson,
} from './import-parse.js';

/** Lower case, no diacritics: "Ánna" is found with "anna". */
function searchKey(str) {
    return String(str || '').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLocaleLowerCase().trim();
}

document.addEventListener('alpine:init', () => {
    Alpine.data('coordPeople', () => ({
        search: '',
        onlyWarnings: false,

        /** People matching the search and the warnings filter, sorted by name. */
        rows(personList) {
            const q = searchKey(this.search);
            return personList
                .filter(p => (!q || searchKey(p.name).includes(q)) && (!this.onlyWarnings || p.warnings.length > 0))
                .sort((a, b) => a.name.localeCompare(b.name));
        },

        edit(key) {
            this.$dispatch('coord-person', { key });
        },

        add() {
            this.$dispatch('coord-person', { key: null });
        },

        importing: false,

        closeImport(page) {
            page.clearErrors();
            this.importing = false;
        },

        /** Experience level label of a person ("" if none). */
        levelLabel(page, p) {
            const o = page.model.experience.options[p.level];
            return o ? page.t(o) : '';
        },

        /** "{Field} fehlt" for the first missing field, "+n" for further ones. */
        missingText(page, p) {
            const [first] = p.missingFields;
            if (!first) return '';
            const text = page.$t('coord.field_missing', { field: page.fieldLabel(first) });
            return p.missingFields.length > 1 ? `${text} +${p.missingFields.length - 1}` : text;
        },

        /** Attendance as "Fr 18.07. 16:00 bis So 14:00" with open ends left out. */
        attendanceLabel(page, p) {
            const { from, until } = p.attendance;
            const fmt = d => `${page.dayLabel(d)} ${page.time(d)}`;
            if (from && until) return page.$t('coord.attendance_range', { from: fmt(from), until: fmt(until) });
            if (from) return page.$t('coord.attendance_from', { from: fmt(from) });
            if (until) return page.$t('coord.attendance_until', { until: fmt(until) });
            return '';
        },

        /** Target in hours; the plan default is marked with an asterisk. */
        targetLabel(page, p) {
            if (p.targetMin === null) return '';
            return page.number(p.targetMin / 60) + (p.row?.target_minutes == null ? '*' : '');
        },

        /** Shown value of a custom field for a person. */
        fieldValue(page, p, f) {
            const v = p.row?.values?.[f.id];
            if (v === undefined || v === null || v === '') return '';
            if (f.kind === 'choice') {
                const o = f.options.find(x => x.id === v);
                return o ? page.t(o) : '';
            }
            if (f.kind === 'boolean') return v ? page.$t('coord.yes') : '';
            if (f.kind === 'number') return page.number(v);
            return String(v);
        },
    }));

    Alpine.data('coordPersonModal', () => ({
        isNew: true,
        originalName: '',
        hasRow: false,
        form: { name: '', from: '', until: '', targetHours: '', prefersLongDays: false, values: {} },
        mergeAsk: false,
        confirmDelete: false,

        /** Opens the dialog for a person key, or empty for a new person. */
        open(detail, page, dialog) {
            page.clearErrors();
            this.mergeAsk = false;
            this.confirmDelete = false;
            const p = detail.key ? page.model.persons.get(detail.key) : null;
            this.isNew = !p;
            this.originalName = p ? p.name : '';
            this.hasRow = !!p?.row;
            this.form = {
                name: p ? p.name : '',
                from: p?.attendance.from ? toInputValue(p.attendance.from) : '',
                until: p?.attendance.until ? toInputValue(p.attendance.until) : '',
                targetHours: p?.row?.target_minutes != null ? String(p.row.target_minutes / 60) : '',
                prefersLongDays: !!p?.prefersLongDays,
                values: { ...(p?.row?.values || {}) },
            };
            dialog.showModal();
        },

        close(page, dialog) {
            page.clearErrors();
            dialog.close();
        },

        /** Request body of the person upsert. */
        payload(plan) {
            const f = this.form;
            const values = {};
            for (const field of plan.fields) {
                const v = f.values[field.id];
                if (v === undefined || v === null || v === '' || v === false) continue;
                values[field.id] = field.kind === 'number' ? Number(v) : v;
            }
            const hours = parseFloat(String(f.targetHours).replace(',', '.'));
            return {
                name: f.name.trim(),
                available_from: f.from ? serializeDateTime(fromInputValue(f.from)) : null,
                available_until: f.until ? serializeDateTime(fromInputValue(f.until)) : null,
                target_minutes: Number.isFinite(hours) ? Math.round(hours * 60) : null,
                prefers_long_days: f.prefersLongDays,
                values,
            };
        },

        /**
         * Saves the person. A changed name renames all participations first; if the new name belongs
         * to somebody else the server answers 409 and the dialog asks whether to merge.
         */
        async save(page, dialog, merge = false) {
            if (page.busy) return;
            const body = this.payload(page.plan);
            if (!body.name) return;
            page.busy = true;
            page.clearErrors();
            try {
                if (!this.isNew && body.name !== this.originalName) {
                    await page.api('POST', '/people/rename', { from: this.originalName, to: body.name, merge });
                }
                await page.api('PUT', '/people', body);
                dialog.close();
                await page.load(true);
            } catch (e) {
                if (e.status === 409 && !merge) this.mergeAsk = true;
                else page.fail(e, true);
            } finally {
                page.busy = false;
            }
        },

        /** Deletes the stored details of the person (participations stay). */
        async remove(page, dialog) {
            if (page.busy) return;
            page.busy = true;
            page.clearErrors();
            try {
                await page.api('DELETE', `/people/${encodeURIComponent(this.originalName)}`);
                dialog.close();
                await page.load(true);
            } catch (e) {
                page.fail(e, true);
            } finally {
                page.busy = false;
                this.confirmDelete = false;
            }
        },
    }));

    Alpine.data('coordImport', () => ({
        text: '',
        table: null,
        mapping: [],
        preview: { people: [], errors: [], counts: { new: 0, changed: 0, same: 0 } },
        result: null,

        /** What a column can be imported into, with the headings recognised for it. */
        targets(page) {
            const own = (key, kind, label, ...names) => ({ key, kind, label, names: [label, ...names] });
            const targets = [
                own('name', 'name', page.$t('coord.col_name'), 'Name', 'Nickname', 'Spitzname', 'Nick'),
                ...page.plan.fields.map(field => ({
                    key: `f${field.id}`, kind: field.kind, field,
                    label: page.fieldLabel(field), names: [field.label_de || '', field.label_en || ''],
                })),
                own('target', 'hours', page.$t('coord.target_hours'), 'Soll-Stunden', 'Target hours'),
                own('long', 'long', page.$t('coord.prefers_long_days'), 'Lange Tage', 'Long days'),
            ];
            if (page.plan.attendance_mode !== 'off') {
                targets.push(
                    own('from', 'from', page.$t('coord.present_from'), 'Anwesend von', 'Anwesend ab', 'Present from'),
                    own('until', 'until', page.$t('coord.present_until'), 'Anwesend bis', 'Present until'),
                );
            }
            return targets;
        },

        async pickFile(page, input) {
            const file = input.files?.[0];
            if (!file) return;
            this.text = decodeText(new Uint8Array(await file.arrayBuffer()));
            input.value = ''; // the same file can be chosen again after a correction
            this.read(page);
        },

        /** Reads the text anew and guesses the columns. */
        read(page) {
            page.clearErrors();
            const targets = this.targets(page);
            const table = splitHeader(parseTable(this.text), targets);
            this.table = table.rows.length ? table : null;
            this.mapping = this.table ? guessMapping(table, targets) : [];
            this.check(page);
        },

        /** Assigns a column; a target can only be used by one column. */
        assign(page, column, key) {
            this.mapping = this.mapping.map((k, i) => (i === column ? key : k === key ? '' : k));
            this.check(page);
        },

        /** Converts the rows and tells for each what the import would do. */
        check(page) {
            const counts = { new: 0, changed: 0, same: 0 };
            const { people, errors } = this.table
                ? convertRows(this.table.rows, this.mapping, this.targets(page))
                : { people: [], errors: [] };
            for (const p of people) {
                if (p.errors.length) {
                    p.status = 'error';
                    continue;
                }
                const person = page.model.persons.get(personKey(p.data.name));
                p.status = !person ? 'new' : changesPerson(p.data, person.row) ? 'changed' : 'same';
                counts[p.status]++;
            }
            this.preview = { people, errors, counts };
        },

        get hasName() {
            return this.mapping.includes('name');
        },

        get tooMany() {
            return this.preview.people.length > MAX_PEOPLE;
        },

        get canSubmit() {
            return this.hasName && this.preview.people.length > 0 && !this.tooMany && !this.preview.errors.length;
        },

        /** Rows of the preview table, faulty ones first, at most 100. */
        shownRows() {
            const faulty = this.preview.people.filter(p => p.errors.length);
            return [...faulty, ...this.preview.people.filter(p => !p.errors.length)].slice(0, 100);
        },

        /** Column indexes that are imported. */
        columns() {
            return this.mapping.map((key, i) => (key ? i : -1)).filter(i => i >= 0);
        },

        targetLabel(page, key) {
            return this.targets(page).find(t => t.key === key)?.label || '';
        },

        errorText(page, e) {
            if (e.type === 'value') {
                return page.$t('coord.import_bad_value', { value: e.value, field: this.targetLabel(page, e.key) });
            }
            return page.$t(`coord.import_${e.type}`);
        },

        /** CSV with only the header row, readable by Excel. */
        downloadTemplate(page) {
            const quote = s => (/[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
            const header = this.targets(page).map(t => quote(t.label)).join(';');
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([`\uFEFF${header}\r\n`], { type: 'text/csv;charset=utf-8' }));
            link.download = `${page.$t('coord.import_template_file')}.csv`;
            link.click();
            URL.revokeObjectURL(link.href);
        },

        async submit(page) {
            if (page.busy || !this.canSubmit) return;
            page.busy = true;
            page.clearErrors();
            try {
                this.result = await page.api('POST', '/people/import', { people: this.preview.people.map(p => p.data) });
                await page.load(true);
            } catch (e) {
                page.fail(e, true);
            } finally {
                page.busy = false;
            }
        },
    }));
});
