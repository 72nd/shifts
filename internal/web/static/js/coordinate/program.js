/**
 * Program tab: list of the program items, filters, bulk changes and the item dialog (prj/ui-plan-programm.md).
 *
 * The items are loaded by the page (programItems); how they relate to shifts is computed in program.js.
 * As in people.js the page scope is passed in as `page`.
 */
import {
    parseDateTime, serializeDateTime, toInputValue, fromInputValue, addMinutes, daysBetween, logicalDay,
    parseDate, dateKey, formatDate,
} from '../datetime.js';
import { groupByDay, itemProblems, shiftForGap, movePatches, typePatches } from '../program.js';
import { PROGRAM_BATCH, plain } from '../program-import.js';
import { selectableTable, sortableTable } from './table.js';

/** Widths of the columns in rem: checkbox, time, title, types, shifts (see .col-sticky-3). */
const COLUMNS = [2.75, 8, 18, 14, 22];

/** Lower case, no diacritics. */
function searchKey(str) {
    return String(str || '').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLocaleLowerCase().trim();
}

/** The plan's day boundary in minutes after midnight. */
export function boundaryMinutes(plan) {
    const [hours, minutes] = String(plan.day_boundary_time || '00:00').split(':').map(Number);
    return hours * 60 + minutes || 0;
}

export function itemTitle(page, item) {
    const { title_de: de, title_en: en } = item;
    if (!page.plan.is_multilingual) return en || de;
    return (page.lang() === 'de' ? de || en : en || de);
}

/** Problems of an item as { error, text, problem } for the row-issues partial. */
export function itemIssues(page, item) {
    return itemProblems(item, page.types).map(problem => {
        let text;
        if (problem.kind === 'no_type') text = page.$t('coord.program_no_type');
        else {
            text = problem.kind === 'gap'
                ? page.$t('coord.program_gap', { from: page.time(problem.from), to: page.time(problem.to) })
                : page.$t('coord.program_no_shift');
            const type = page.types.find(t => t.id === problem.typeId);
            // "no shift" for the only linked type needs no type name, the types column shows it
            if (type && (problem.kind === 'gap' || item.type_ids.length > 1)) {
                text = page.$t('coord.program_gap_of', { type: page.typeTitle(type), gap: text });
            }
        }
        return { error: false, text, problem };
    });
}

/** Opens the shift dialog of the page, filled in for a gap. */
export function addShiftFor(page, problem) {
    const type = page.types.find(t => t.id === problem.typeId) || null;
    const { start, duration } = shiftForGap(problem);
    page.shiftModal.openWith(null, type, false, start);
    page.shiftModal.duration = duration;
}

/** Sends the list in chunks of the batch limit; `key` is "items" or "ids". */
export async function sendBatch(page, method, key, list) {
    for (let i = 0; i < list.length; i += PROGRAM_BATCH) {
        await page.api(method, '/program/batch', { [key]: list.slice(i, i + PROGRAM_BATCH) });
    }
}

/** The fields to create an item again. */
function copyOf(item) {
    const { id, description_de_html: de, description_en_html: en, external_id: externalId, ...rest } = item;
    return externalId ? { ...rest, external_id: externalId } : rest;
}

document.addEventListener('alpine:init', () => {
    Alpine.data('coordProgram', () => ({
        search: '',
        typeFilter: '',
        quick: 'all', // 'all' | 'gaps'
        ...selectableTable(),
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

    Alpine.data('coordProgramModal', () => ({
        id: null, // null = new item
        form: { titleDE: '', titleEN: '', start: '', duration: '', typeIds: [], link: '', descDE: '', descEN: '' },
        externalId: '',
        englishTouched: false,
        errors: {},
        confirmDelete: false,
        keys: [], // item IDs in the order of the list the dialog was opened from
        opened: '', // the form as opened, to notice changes

        open(detail, page, dialog) {
            page.clearErrors();
            const item = page.programItems.find(i => i.id === detail.id);
            this.id = item ? item.id : null;
            this.keys = detail.keys || [];
            this.fill(page, item);
            if (!dialog.open) dialog.showModal();
        },

        /** Fills the form from an item, or empty with the given start and types. */
        fill(page, item, start = null, typeIds = []) {
            this.errors = {};
            this.confirmDelete = false;
            this.externalId = item?.external_id || '';
            this.form = {
                titleDE: item?.title_de || '',
                titleEN: item?.title_en || '',
                start: toInputValue(item ? parseDateTime(item.start_time)
                    : start || addMinutes(parseDate(page.plan.start_date), 10 * 60)),
                duration: String(item?.duration ?? 60),
                typeIds: (item?.type_ids || typeIds).map(String),
                link: item?.link_url || '',
                descDE: plain(item?.description_de),
                descEN: plain(item?.description_en),
            };
            this.englishTouched = this.form.titleEN !== this.form.titleDE;
            this.opened = JSON.stringify(this.form);
        },

        /** The English title follows the German one until it gets its own. */
        germanTitle() {
            if (!this.englishTouched) this.form.titleEN = this.form.titleDE;
        },

        get position() {
            return this.id === null ? -1 : this.keys.indexOf(this.id);
        },

        item(page) {
            return page.programItems.find(i => i.id === this.id);
        },

        itemTitle,

        /** Start and end as entered, or null while incomplete. */
        span() {
            const start = fromInputValue(this.form.start);
            const duration = Number(this.form.duration);
            return start && Number.isInteger(duration) && duration > 0 && duration <= 44640
                ? { start, duration, end: addMinutes(start, duration) } : null;
        },

        until(page) {
            const span = this.span();
            return span ? page.$t('coord.program_until', { time: page.time(span.end) }) : '';
        },

        /** What shifts are missing for the entered time and types. */
        issues(page) {
            const span = this.span();
            if (this.id === null || !span) return [];
            const item = {
                start_time: serializeDateTime(span.start), duration: span.duration, type_ids: this.form.typeIds.map(Number),
            };
            return itemIssues(page, item).filter(i => i.problem.kind !== 'no_type');
        },

        addShift(page, issue) {
            addShiftFor(page, issue.problem);
        },

        /** Sets the field errors; true if the form can be sent. */
        check(page) {
            const f = this.form;
            const errors = {};
            const both = page.plan.is_multilingual;
            if (!f.titleEN.trim() || (both && !f.titleDE.trim())) {
                errors.title = page.$t(both ? 'coord.program_error_title_both' : 'coord.program_error_title');
            }
            const start = fromInputValue(f.start);
            const { start_date: from, end_date: to } = page.plan;
            const day = start && dateKey(logicalDay(start, boundaryMinutes(page.plan)));
            if (!start || day < from || day > to) {
                errors.start = page.$t('coord.program_error_outside', { from: page.dayLabel(from), to: page.dayLabel(to) });
            }
            const duration = Number(f.duration);
            if (!Number.isInteger(duration) || duration < 1 || duration > 44640) {
                errors.duration = page.$t('coord.program_error_duration');
            }
            if (f.link.trim() && !/^https?:\/\/[^\s/]\S*$/i.test(f.link.trim())) {
                errors.link = page.$t('coord.program_error_link');
            }
            this.errors = errors;
            return !Object.keys(errors).length;
        },

        payload(page) {
            const f = this.form;
            const both = page.plan.is_multilingual;
            return {
                start_time: serializeDateTime(fromInputValue(f.start)),
                duration: Number(f.duration),
                title_de: both ? f.titleDE.trim() : '',
                title_en: f.titleEN.trim(),
                // A plan without a second language keeps what it has
                description_de: both ? f.descDE.trim() : this.item(page)?.description_de || '',
                description_en: f.descEN.trim(),
                link_url: f.link.trim(),
                type_ids: f.typeIds.map(Number),
            };
        },

        /** true when saved; the dialog stays open. */
        async store(page) {
            if (page.busy || !this.check(page)) return false;
            page.busy = true;
            page.clearErrors();
            try {
                const body = this.payload(page);
                if (this.id === null) await page.api('POST', '/program', body);
                else await page.api('PUT', `/program/${this.id}`, body);
                await page.load(true);
                return true;
            } catch (e) {
                page.fail(e, true);
                return false;
            } finally {
                page.busy = false;
            }
        },

        async save(page, dialog) {
            if (await this.store(page)) dialog.close();
        },

        /** Saves and starts the next item where this one ends, with the same types. */
        async saveAndNext(page, title) {
            if (!(await this.store(page))) return;
            this.fill(page, null, this.span()?.end, this.form.typeIds.map(Number));
            this.$nextTick(() => title().focus());
        },

        /** Saves a changed form and shows the previous (-1) or next (+1) item of the list. */
        async step(page, dialog, by) {
            const id = this.keys[this.position + by];
            if (id === undefined || page.busy) return;
            if (JSON.stringify(this.form) !== this.opened && !(await this.store(page))) return;
            const keys = this.keys.filter(k => page.programItems.some(i => i.id === k));
            if (keys.includes(id)) this.open({ id, keys }, page, dialog);
            else dialog.close();
        },

        async remove(page, dialog) {
            const item = this.item(page);
            if (page.busy || !item) return;
            page.busy = true;
            page.clearErrors();
            try {
                const copy = copyOf(item);
                await page.api('DELETE', `/program/${item.id}`);
                page.lastUndo = { run: () => sendBatch(page, 'POST', 'items', [copy]) };
                page.showToast(page.plural('program_deleted', 1), true);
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
});
