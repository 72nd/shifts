/**
 * Program tab: list of the program items, filters and bulk changes (prj/ui-plan-programm.md).
 *
 * The items are loaded by the page (programItems); how they relate to shifts is computed in program.js.
 * As in people.js the page scope is passed in as `page`.
 */
import { parseDateTime, addMinutes, daysBetween, logicalDay, parseDate, dateKey, formatDate } from '../datetime.js';
import { groupByDay, itemProblems, shiftForGap, movePatches, typePatches } from '../program.js';
import { PROGRAM_BATCH } from '../program-import.js';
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
});
