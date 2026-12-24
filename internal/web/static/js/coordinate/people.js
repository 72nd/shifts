/**
 * People tab: list, person dialog and import (prj/coordination-plan.md, 9.3).
 *
 * The list only filters and formats what the model provides. The dialogs call the people API
 * through the page ($data of the page scope is passed in as `page`), so the nested components do
 * not rely on `this` reaching the parent scope.
 */
import { toInputValue, fromInputValue, serializeDateTime, parseDate, formatDate, daysBetween } from '../datetime.js';
import { sortRows, sortableTable, selectableTable } from './table.js';
import { personKey } from '../stats/compute.js';
import {
    MAX_PEOPLE, decodeText, parseTable, splitHeader, guessMapping, convertRows, changesPerson,
} from './import-parse.js';

/** Warnings the difference column shows instead of the warnings column. */
const TARGET_WARNINGS = ['under_target', 'over_target'];

/** Width of the checkbox column in rem, as .col-sticky-2 assumes (tailwind-input.css). */
const SELECT_WIDTH = 2.75;

/** Lower case, no diacritics: "Ánna" is found with "anna". */
function searchKey(str) {
    return String(str || '').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLocaleLowerCase().trim();
}

document.addEventListener('alpine:init', () => {
    Alpine.data('coordPeople', () => ({
        search: '',
        quick: 'all', // 'all' | 'warnings' | 'under' | 'missing'
        ...sortableTable('name'),
        ...selectableTable(),
        bulk: { mode: 'level', value: '', fieldId: '' },

        /** The visible columns in order. Widths in rem; spare width is shared out in proportion. */
        columns(page) {
            const t = key => page.$t(`coord.${key}`);
            const flags = page.model.flags;
            const col = (key, label, width, extra = {}) => ({ key, label, width, ...extra });
            const num = (key, label, width, extra = {}) => col(key, label, width, { num: true, descFirst: true, ...extra });
            return [
                col('name', t('col_name'), 12),
                page.model.experience.field && col('level', t('col_experience'), 8, { descFirst: true }),
                num('hours', t('col_hours_target'), 7.5, { title: t('col_hours_target_long') }),
                this.hasTarget(page) && num('diff', t('col_diff'), 5.5, { title: t('col_diff_long'), descFirst: false }),
                col('warnings', t('col_warnings'), 16, { descFirst: true }),
                flags.anyFactor && num('load', t('col_load'), 4.5),
                flags.anyFactor && num('avg', t('col_avg_short'), 4, { title: t('col_avg_factor') }),
                flags.anyPopular && num('popular', '★', 3.5, { title: t('col_popular') }),
                flags.anyDeclined && num('declined', '✗', 3.5, { title: t('col_declined') }),
                page.plan.attendance_mode !== 'off' && col('present', t('col_present'), 11),
                ...this.customFields(page).map(f => col(`f${f.id}`, page.fieldLabel(f), f.kind === 'number' ? 6 : 8,
                    { field: f, num: f.kind === 'number', descFirst: f.kind === 'number' })),
            ].filter(Boolean);
        },

        /** Head and rows share this so their columns line up. */
        tableStyle(page) {
            const width = this.columns(page).reduce((sum, c) => sum + c.width, SELECT_WIDTH);
            return `min-width: ${width}rem`;
        },

        customFields(page) {
            return page.plan.fields.filter(f => f.id !== page.plan.experience_field_id);
        },

        hasTarget(page) {
            return [...page.model.persons.values()].some(p => p.targetMin !== null);
        },

        matches(p, quick) {
            if (quick === 'warnings') return p.warnings.some(w => !TARGET_WARNINGS.includes(w.kind));
            if (quick === 'under') return p.warnings.some(w => w.kind === 'under_target');
            if (quick === 'missing') return p.missingRequired;
            return true;
        },

        quickFilters(page, personList) {
            const labels = { all: 'filter_all', warnings: 'people_filter_warnings', under: 'people_filter_under', missing: 'people_filter_missing' };
            return Object.entries(labels)
                .map(([key, label]) => ({ key, label: page.$t(`coord.${label}`), count: personList.filter(p => this.matches(p, key)).length }))
                // A filter that would show nothing is left out, unless it is the active one
                .filter(q => q.key === 'all' || q.count || q.key === this.quick);
        },

        /** People matching search and quick filter in the chosen order. */
        rows(page, personList) {
            const q = searchKey(this.search);
            const shown = personList.filter(p => (!q || searchKey(p.name).includes(q)) && this.matches(p, this.quick));
            const column = this.columns(page).find(c => c.key === this.sortKey);
            return sortRows(shown, p => this.sortValue(page, p, column), this.sortDesc, (a, b) => a.name.localeCompare(b.name));
        },

        sortValue(page, p, column) {
            if (column?.field) {
                const f = column.field;
                const v = p.row?.values?.[f.id];
                if (v === undefined || v === null || v === '') return null;
                if (f.kind === 'choice') return f.options.findIndex(o => o.id === v);
                if (f.kind === 'boolean') return v ? 1 : 0;
                return v;
            }
            switch (column?.key) {
                case 'level': return p.level < 0 ? null : p.level;
                case 'hours': return p.hours;
                case 'diff': return this.diff(p);
                case 'warnings': {
                    const issues = this.issues(page, p);
                    return issues.length ? issues.filter(i => i.error).length * 100 + issues.length : null;
                }
                case 'load': return p.load;
                case 'avg': return p.hours > 0 ? p.load / p.hours : null;
                case 'popular': return p.popularScore;
                case 'declined': return p.wishesDeclined;
                case 'present': {
                    const start = p.attendance.from || p.attendance.until;
                    return start ? start.getTime() : null;
                }
                default: return p.name;
            }
        },

        /** Hours above (+) or below (-) the target; null without a target. */
        diff(p) {
            return p.targetMin === null ? null : Math.round((p.hours - p.targetMin / 60) * 10) / 10;
        },

        diffLabel(page, p) {
            const d = this.diff(p);
            if (d === null) return '';
            if (!d) return '±0';
            return (d > 0 ? '+' : '−') + page.number(Math.abs(d));
        },

        isOver(p) {
            return p.warnings.some(w => w.kind === 'over_target');
        },

        targetTitle(page, p) {
            return p.row?.target_minutes == null ? page.$t('coord.target_default', { hours: page.number(p.targetMin / 60) }) : '';
        },

        /**
         * Warnings of a person as { error, text }, errors first, several of one kind merged. Below and above
         * target are not listed: the difference column shows them.
         */
        issues(page, p) {
            const kinds = new Map();
            for (const w of p.warnings) {
                if (TARGET_WARNINGS.includes(w.kind)) continue;
                const entry = kinds.get(w.kind);
                if (entry) entry.count++;
                else kinds.set(w.kind, { warning: w, count: 1 });
            }
            return [...kinds.values()]
                .map(({ warning, count }) => {
                    const text = page.warningText(warning);
                    return { error: warning.kind === 'overlap', text: count > 1 ? page.$t('coord.warn_times', { text, count }) : text };
                })
                .sort((a, b) => b.error - a.error);
        },

        /** The phone row has no field columns, so it also names a missing required field. */
        phoneIssues(page, p) {
            const issues = this.issues(page, p);
            if (p.missingRequired) issues.push({ error: false, text: this.missingText(page, p) });
            return issues;
        },

        /** On phones: the value of the sorted column when the row does not show it anyway. */
        extraLabel(page, p) {
            if (['name', 'level', 'hours', 'diff', 'warnings'].includes(this.sortKey)) return '';
            const column = this.columns(page).find(c => c.key === this.sortKey);
            if (!column) return '';
            let value;
            if (column.field) value = this.fieldValue(page, p, column.field);
            else if (column.key === 'present') value = this.attendanceLabel(page, p);
            else if (column.key === 'avg') value = page.avgFactor(p);
            else if (column.key === 'load') value = page.number(p.load);
            else value = String(this.sortValue(page, p, column));
            return `${column.label}: ${value || '–'}`;
        },

        isMissing(p, f) {
            return p.missingFields.some(m => m.id === f.id);
        },

        /** Opens the dialog; it can step through the rows in the order shown. */
        edit(key, page, personList) {
            this.$dispatch('coord-person', { key, keys: this.keys(page, personList) });
        },

        keys(page, personList) {
            return this.rows(page, personList).map(p => p.key);
        },

        /** The picked people, also those a filter hides. Deleted ones drop out. */
        picked(personList) {
            return personList.filter(p => this.selected.has(p.key));
        },

        hiddenCount(page, personList) {
            const shown = new Set(this.keys(page, personList));
            return this.picked(personList).filter(p => !shown.has(p.key)).length;
        },

        openBulk(mode, page, dialog) {
            page.clearErrors();
            this.bulk = { mode, value: '', fieldId: this.customFields(page)[0]?.id ?? '' };
            dialog.showModal();
        },

        bulkField(page) {
            return this.customFields(page).find(f => f.id === Number(this.bulk.fieldId));
        },

        /** What the bulk dialog sends for one person, and what brings the old state back. */
        bulkChange(page, p) {
            const change = { name: p.name };
            const back = { name: p.name };
            if (this.bulk.mode === 'target') {
                const hours = parseFloat(String(this.bulk.value).replace(',', '.'));
                if (Number.isFinite(hours)) change.target_minutes = Math.round(hours * 60);
                else change.reset_target = true;
                if (p.row?.target_minutes != null) back.target_minutes = p.row.target_minutes;
                else back.reset_target = true;
                return { change, back };
            }
            const field = this.bulk.mode === 'level' ? page.model.experience.field : this.bulkField(page);
            let value = this.bulk.value === '' ? null : this.bulk.value;
            if (value !== null && field.kind === 'number') value = Number(value);
            if (field.kind === 'boolean') value = value === 'true' ? true : null;
            change.values = { [field.id]: value };
            back.values = { [field.id]: p.row?.values?.[field.id] ?? null };
            return { change, back };
        },

        async submitBulk(page, personList, dialog) {
            const people = this.picked(personList);
            if (page.busy || !people.length) return;
            page.busy = true;
            page.clearErrors();
            try {
                if (this.bulk.mode === 'delete') {
                    const result = await page.api('POST', '/people/delete', { names: people.map(p => p.name) });
                    page.lastUndo = null;
                    page.showToast(page.$t('coord.people_bulk_deleted', { count: result.deleted }), false);
                } else {
                    const changes = people.map(p => ({ ...this.bulkChange(page, p), stored: !!p.row }));
                    await page.api('POST', '/people/import', { people: changes.map(c => c.change) });
                    page.lastUndo = { run: () => this.undoBulk(page, changes) };
                    page.showToast(page.$t('coord.people_bulk_done', { count: people.length }), true);
                }
                dialog.close();
                this.clearSelection();
                await page.load(true);
            } catch (e) {
                page.fail(e, true);
            } finally {
                page.busy = false;
            }
        },

        /** Restores the old values; people who had no stored details before lose the new ones again. */
        async undoBulk(page, changes) {
            const old = changes.filter(c => c.stored).map(c => c.back);
            const added = changes.filter(c => !c.stored).map(c => c.change.name);
            if (old.length) await page.api('POST', '/people/import', { people: old });
            if (added.length) await page.api('POST', '/people/delete', { names: added });
        },

        add() {
            this.$dispatch('coord-person', { key: null });
        },

        importing: false,

        closeImport(page) {
            page.clearErrors();
            this.importing = false;
        },

        /** "{Field} fehlt" for the first missing field, "+n" for further ones. */
        missingText(page, p) {
            const [first] = p.missingFields;
            if (!first) return '';
            const text = page.$t('coord.field_missing', { field: page.fieldLabel(first) });
            return p.missingFields.length > 1 ? `${text} +${p.missingFields.length - 1}` : text;
        },

        /** Attendance as "Fr 16:00 bis So 14:00" with open ends left out; with dates in plans over a week. */
        attendanceLabel(page, p) {
            const { from, until } = p.attendance;
            const short = daysBetween(parseDate(page.plan.start_date), parseDate(page.plan.end_date)) < 7;
            const day = d => (short ? formatDate(d, page.lang(), { weekday: 'short' }) : page.dayLabel(d));
            const fmt = d => `${day(d)} ${page.time(d)}`;
            if (from && until) return page.$t('coord.attendance_range', { from: fmt(from), until: fmt(until) });
            if (from) return page.$t('coord.attendance_from', { from: fmt(from) });
            if (until) return page.$t('coord.attendance_until', { until: fmt(until) });
            return '';
        },

        /** Shown value of a custom field for a person ("" = empty). */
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
        keys: [], // person keys in the order of the list the dialog was opened from
        opened: '', // the form as opened, to notice changes
        next: null, // key to show after a merge that interrupted stepping

        /** Opens the dialog for a person key, or empty for a new person. */
        open(detail, page, dialog) {
            page.clearErrors();
            this.mergeAsk = false;
            this.confirmDelete = false;
            this.next = null;
            this.keys = detail.keys || [];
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
            this.opened = JSON.stringify(this.form);
            if (!dialog.open) dialog.showModal();
        },

        get position() {
            return this.isNew ? -1 : this.keys.indexOf(personKey(this.originalName));
        },

        /** Saves a changed form and shows the previous (-1) or next (+1) person of the list. */
        async step(page, dialog, by) {
            const key = this.keys[this.position + by];
            if (!key || page.busy) return;
            if (JSON.stringify(this.form) !== this.opened) {
                if (!dialog.querySelector('form').reportValidity()) return;
                if (!(await this.store(page))) {
                    if (this.mergeAsk) this.next = key;
                    return;
                }
            }
            this.show(page, dialog, key);
        },

        /** Opens another person of the list; those deleted meanwhile drop out. */
        show(page, dialog, key) {
            const keys = this.keys.filter(k => page.model.persons.has(k));
            if (keys.includes(key)) this.open({ key, keys }, page, dialog);
            else dialog.close();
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
            const next = merge ? this.next : null;
            this.next = null;
            if (!(await this.store(page, merge))) return;
            if (next) this.show(page, dialog, next);
            else dialog.close();
        },

        /** true when saved; the dialog stays open. */
        async store(page, merge = false) {
            if (page.busy) return false;
            const body = this.payload(page.plan);
            if (!body.name) return false;
            page.busy = true;
            page.clearErrors();
            this.mergeAsk = false;
            try {
                if (!this.isNew && body.name !== this.originalName) {
                    await page.api('POST', '/people/rename', { from: this.originalName, to: body.name, merge });
                    this.renamed(body.name);
                }
                await page.api('PUT', '/people', body);
                await page.load(true);
                return true;
            } catch (e) {
                if (e.status === 409 && !merge) this.mergeAsk = true;
                else page.fail(e, true);
                return false;
            } finally {
                page.busy = false;
            }
        },

        /** The list knows the person under the new name; after a merge only once. */
        renamed(name) {
            const from = personKey(this.originalName);
            const to = personKey(name);
            if (from !== to) {
                this.keys = this.keys.includes(to)
                    ? this.keys.filter(k => k !== from)
                    : this.keys.map(k => (k === from ? to : k));
            }
            this.originalName = name;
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
