/**
 * Program tab: list of the program items, filters, bulk changes, item dialog and import (prj/archive/ui-plan-programm.md).
 *
 * The items are loaded by the page (programItems); how they relate to shifts is computed in program.js.
 * As in people.js the page scope is passed in as `page`.
 */
import {
    parseDateTime, addMinutes, daysBetween, logicalDay, parseDate, dateKey, formatDate,
} from '../datetime.js';
import { groupByDay, itemProblems, movePatches, typePatches } from '../program.js';
import { boundaryMinutes, itemTitle, itemIssues, addShiftFor, sendBatch, copyOf } from '../program-modal.js';
import {
    PROGRAM_TARGETS, plain, parseProgram, previewProgram, programRequests,
} from '../program-import.js';
import { decodeText } from './import-parse.js';
import { selectableTable, sortableTable } from './table.js';

/** Widths of the columns in rem: checkbox, time, title, types, shifts (see .col-sticky-3). */
const COLUMNS = [2.75, 8, 18, 14, 22];

/** Lower case, no diacritics. */
function searchKey(str) {
    return String(str || '').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLocaleLowerCase().trim();
}

document.addEventListener('alpine:init', () => {
    Alpine.data('coordProgram', () => ({
        search: '',
        typeFilter: '',
        quick: 'all', // 'all' | 'gaps'
        ...selectableTable(),
        importing: false,
        syncHead: sortableTable().syncHead,
        bulk: { mode: 'move', minutes: '', typeMode: 'add', typeIds: [] },

        tableStyle() {
            return `min-width: ${COLUMNS.reduce((a, b) => a + b)}rem`;
        },

        columnWidths: COLUMNS,

        matches(page, item, quick) {
            return quick !== 'gaps' || itemProblems(item, page.types).length > 0;
        },

        quickFilters(page) {
            const gaps = page.programItems.filter(i => this.matches(page, i, 'gaps')).length;
            return [
                { key: 'all', label: page.$t('coord.filter_all'), count: page.programItems.length },
                // A filter that would show nothing is left out, unless it is the active one
                ...(gaps || this.quick === 'gaps' ? [{ key: 'gaps', label: page.$t('coord.program_filter_gaps'), count: gaps }] : []),
            ];
        },

        shown(page) {
            const q = searchKey(this.search);
            const type = Number(this.typeFilter);
            return page.programItems.filter(item =>
                (!q || searchKey(`${item.title_de} ${item.title_en}`).includes(q)) &&
                (!type || item.type_ids.includes(type)) &&
                this.matches(page, item, this.quick));
        },

        /** Shown items by logical day. */
        groups(page) {
            return groupByDay(this.shown(page), boundaryMinutes(page.plan));
        },

        keys(page) {
            return this.groups(page).flatMap(g => g.items.map(i => i.id));
        },

        resetFilters() {
            this.search = '';
            this.typeFilter = '';
            this.quick = 'all';
        },

        dayTitle(page, day) {
            return formatDate(parseDate(day), page.lang(), { weekday: 'short', day: '2-digit', month: '2-digit' });
        },

        /** "14:00–14:45"; an end more than a day later names its weekday. */
        timeLabel(page, item) {
            const start = parseDateTime(item.start_time);
            const end = addMinutes(start, item.duration);
            const boundary = boundaryMinutes(page.plan);
            const days = daysBetween(logicalDay(start, boundary), logicalDay(addMinutes(end, -1), boundary));
            const weekday = days ? `${formatDate(parseDate(dateKey(end)), page.lang(), { weekday: 'short' })} ` : '';
            return `${page.time(start)}–${weekday}${page.time(end)}`;
        },

        itemTitle,
        itemIssues,

        add() {
            this.$dispatch('coord-program-item', { id: null });
        },

        /** Opens the dialog; it can step through the items in the order shown. */
        edit(id, page) {
            this.$dispatch('coord-program-item', { id, keys: this.keys(page) });
        },

        itemTypes(page, item) {
            return page.types.filter(t => item.type_ids.includes(t.id));
        },

        typeNames(page, item) {
            return this.itemTypes(page, item).map(t => page.typeTitle(t)).join(', ');
        },

        /** The first problem of an item a shift can solve, or undefined. */
        openGap(page, item) {
            return itemProblems(item, page.types).find(p => p.kind !== 'no_type');
        },

        addShift(page, item) {
            const gap = this.openGap(page, item);
            if (gap) addShiftFor(page, gap);
        },

        closeImport(page) {
            page.clearErrors();
            this.importing = false;
        },

        // --- Bulk changes ---

        /** The picked items, also those a filter hides. Deleted ones drop out. */
        picked(page) {
            return page.programItems.filter(i => this.selected.has(i.id));
        },

        hiddenCount(page) {
            const shown = new Set(this.keys(page));
            return this.picked(page).filter(i => !shown.has(i.id)).length;
        },

        openBulk(mode, page, dialog) {
            page.clearErrors();
            this.bulk = { mode, minutes: '', typeMode: 'add', typeIds: [] };
            dialog.showModal();
        },

        /** Minutes of a move as a whole number, or 0 while there is none. */
        get moveMinutes() {
            const text = String(this.bulk.minutes).trim();
            return /^[+-]?\d{1,6}$/.test(text) ? Number(text) : 0;
        },

        /** Whether the dialog has what it needs. */
        get bulkReady() {
            if (this.bulk.mode === 'move') return this.moveMinutes !== 0;
            if (this.bulk.mode === 'types') return this.bulk.typeMode === 'replace' || this.bulk.typeIds.length > 0;
            return true;
        },

        async submitBulk(page, dialog) {
            const items = this.picked(page);
            if (page.busy || !items.length || !this.bulkReady) return;
            page.busy = true;
            page.clearErrors();
            try {
                if (this.bulk.mode === 'delete') await this.deleteItems(page, items);
                else if (this.bulk.mode === 'move') await this.moveItems(page, items);
                else await this.retypeItems(page, items);
                dialog.close();
                this.clearSelection();
                await page.load(true);
            } catch (e) {
                page.fail(e, true);
                await page.load(true);
            } finally {
                page.busy = false;
            }
        },

        async moveItems(page, items) {
            const back = items.map(i => ({ id: i.id, start_time: i.start_time }));
            await sendBatch(page, 'PUT', 'items', movePatches(items, this.moveMinutes));
            page.lastUndo = { run: () => sendBatch(page, 'PUT', 'items', back) };
            page.showToast(page.plural('program_moved', items.length), true);
        },

        async retypeItems(page, items) {
            const patches = typePatches(items, this.bulk.typeMode, this.bulk.typeIds.map(Number));
            const changed = new Set(patches.map(p => p.id));
            const back = items.filter(i => changed.has(i.id)).map(i => ({ id: i.id, type_ids: i.type_ids }));
            await sendBatch(page, 'PUT', 'items', patches);
            page.lastUndo = patches.length ? { run: () => sendBatch(page, 'PUT', 'items', back) } : null;
            page.showToast(page.plural('program_types_done', patches.length), patches.length > 0);
        },

        async deleteItems(page, items) {
            const copies = items.map(copyOf);
            await sendBatch(page, 'DELETE', 'ids', items.map(i => i.id));
            page.lastUndo = { run: () => sendBatch(page, 'POST', 'items', copies) };
            page.showToast(page.plural('program_deleted', items.length), true);
        },
    }));

    Alpine.data('coordProgramImport', () => ({
        text: '',
        parsed: parseProgram('', {}),
        preview: null,
        defaultTypeId: '',
        deleteMissing: false,
        result: null,

        context(page) {
            return {
                startDate: page.plan.start_date,
                endDate: page.plan.end_date,
                boundary: boundaryMinutes(page.plan),
                multilingual: page.plan.is_multilingual,
                types: page.types,
                defaultTypeId: Number(this.defaultTypeId) || null,
            };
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
            this.deleteMissing = false;
            this.parsed = parseProgram(this.text, this.context(page));
        },

        /** Assigns a column; a target can only be used by one column. */
        assign(page, column, key) {
            const mapping = this.parsed.mapping.map((k, i) => (i === column ? key : k === key ? '' : k));
            this.parsed = parseProgram(this.text, this.context(page), mapping);
        },

        /** Compares the list with the stored program; run by x-effect, so it follows live changes. */
        check(page) {
            this.preview = previewProgram(this.parsed, page.programItems, this.context(page));
        },

        get targets() {
            return PROGRAM_TARGETS.map(t => t.key);
        },

        get canSubmit() {
            const p = this.preview;
            return !!p && !p.blocked && p.counts.new + p.counts.changed + (this.deleteMissing ? p.missing.length : 0) > 0;
        },

        errorText(page, error) {
            return page.$t(`coord.program_err_${error.key}`, { value: error.value });
        },

        statusText(page, row) {
            if (row.status !== 'changed') return page.$t(`coord.import_status_${row.status === 'new' ? 'new' : 'same'}`);
            const labels = {
                start_time: 'program_start', duration: 'program_target_duration', title_de: 'program_col_title',
                title_en: 'program_col_title', description_de: 'program_description', description_en: 'program_description',
                link_url: 'program_link', link_label_de: 'program_link', link_label_en: 'program_link',
                link2_url: 'program_link2', link2_label_de: 'program_link2', link2_label_en: 'program_link2', external_id: 'program_target_external_id', type_ids: 'program_types',
            };
            const fields = [...new Set(row.changes.map(c => page.$t(`coord.${labels[c]}`)))].join(', ');
            return page.$t('coord.program_import_changed', { fields });
        },

        /** Day and time of a previewed item. */
        when(page, item) {
            const start = parseDateTime(item.start_time);
            return `${page.dayLabel(start)} ${page.time(start)}–${page.time(addMinutes(start, item.duration))}`;
        },

        rowTypes(page, row) {
            return page.types.filter(t => row.item.type_ids.includes(t.id)).map(t => page.typeTitle(t)).join(', ');
        },

        /** Examples of the line form with the plan's own type names. */
        examples(page) {
            const [first, second] = page.types.map(t => page.typeTitle(t));
            const a = `@${first || page.$t('coord.program_import_example_type')}`;
            const b = second ? ` @${second}` : '';
            return [
                { key: 'line', text: `1 14:00-14:45 Keynote ${a}` },
                { key: 'range', text: `1 15:00+90m Panel ${a}${b}` },
                { key: 'default', text: `[${a}]` },
                { key: 'comment', text: `# ${page.$t('coord.program_import_example_comment')}` },
            ];
        },

        insert(page, line) {
            this.text = this.text && !this.text.endsWith('\n') ? `${this.text}\n${line}\n` : `${this.text}${line}\n`;
            this.read(page);
        },

        /** CSV with only the header row, readable by Excel. */
        downloadTemplate(page) {
            const languages = key => (page.plan.is_multilingual ? [`${key}_de`, `${key}_en`] : [key]);
            const labels = key => (page.plan.is_multilingual ? languages(key) : [`${key}_en`]);
            const links = ['link', ...labels('link_label'), 'link2', ...labels('link2_label')];
            const keys = ['external_id', 'day', 'start', 'end', ...languages('title'), 'types', ...links, ...languages('description')];
            const header = keys.map(k => page.$t(`coord.program_target_${k}`)).join(';');
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([`\uFEFF${header}\r\n`], { type: 'text/csv;charset=utf-8' }));
            link.download = `${page.$t('coord.program_import_template_file')}.csv`;
            link.click();
            URL.revokeObjectURL(link.href);
        },

        /** The three requests are atomic one by one, so a failure names what is saved already. */
        async submit(page) {
            if (page.busy || !this.canSubmit) return;
            page.busy = true;
            page.clearErrors();
            const requests = programRequests(this.preview, { deleteMissing: this.deleteMissing });
            const done = { created: 0, updated: 0, deleted: 0 };
            const steps = [
                ['POST', requests.create, 'created', 'items'],
                ['PUT', requests.update, 'updated', 'items'],
                ['DELETE', requests.remove, 'deleted', 'ids'],
            ];
            try {
                for (const [method, bodies, count, key] of steps) {
                    for (const body of bodies) {
                        await page.api(method, '/program/batch', body);
                        done[count] += body[key].length;
                    }
                }
                this.result = done;
                page.lastUndo = null;
            } catch (e) {
                const saved = done.created + done.updated + done.deleted;
                if (saved) e.message = page.$t('coord.program_import_partial', { done: saved, message: e.message });
                page.fail(e, true);
            } finally {
                await page.load(true);
                page.busy = false;
            }
        },
    }));
});
