/**
 * The dialog to add or edit one program item (partials/coord-program-modal.html), used by the Program tab
 * of the coordination and by the plan page. The surrounding scope is passed in as `page` and provides:
 * plan, types, programItems, busy, api(), load(), fail(), clearErrors(), showToast(), plural(), lastUndo,
 * shiftModal, $t, lang(), time(), dayLabel(), typeTitle(), typeTone(), modalError.
 */
import {
    parseDateTime, serializeDateTime, toInputValue, fromInputValue, addMinutes, logicalDay, parseDate, dateKey,
} from './datetime.js';
import { itemProblems, shiftForGap } from './program.js';
import { PROGRAM_BATCH, plain } from './program-import.js';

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
export function copyOf(item) {
    const { id, description_de_html: de, description_en_html: en, external_id: externalId, ...rest } = item;
    return externalId ? { ...rest, external_id: externalId } : rest;
}

/** A label needs a link; in two languages one text fills the other. */
function linkLabels(url, labelDE, labelEN, multilingual) {
    if (!url.trim()) return ['', ''];
    const de = labelDE.trim();
    const en = labelEN.trim();
    return multilingual ? [de || en, en || de] : ['', en];
}

document.addEventListener('alpine:init', () => {
    Alpine.data('coordProgramModal', () => ({
        id: null, // null = new item
        form: { titleDE: '', titleEN: '', start: '', duration: '', typeIds: [], link: '', descDE: '', descEN: '', linkLabelDE: '', linkLabelEN: '', link2: '', link2LabelDE: '', link2LabelEN: '' },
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
                linkLabelDE: item?.link_label_de || '',
                linkLabelEN: item?.link_label_en || '',
                link2: item?.link2_url || '',
                link2LabelDE: item?.link2_label_de || '',
                link2LabelEN: item?.link2_label_en || '',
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
            for (const key of ['link', 'link2']) {
                if (f[key].trim() && !/^https?:\/\/[^\s/]\S*$/i.test(f[key].trim())) {
                    errors[key] = page.$t('coord.program_error_link');
                }
            }
            this.errors = errors;
            return !Object.keys(errors).length;
        },

        payload(page) {
            const f = this.form;
            const both = page.plan.is_multilingual;
            const [labelDE, labelEN] = linkLabels(f.link, f.linkLabelDE, f.linkLabelEN, both);
            const [label2DE, label2EN] = linkLabels(f.link2, f.link2LabelDE, f.link2LabelEN, both);
            return {
                start_time: serializeDateTime(fromInputValue(f.start)),
                duration: Number(f.duration),
                title_de: both ? f.titleDE.trim() : '',
                title_en: f.titleEN.trim(),
                // A plan without a second language keeps what it has
                description_de: both ? f.descDE.trim() : this.item(page)?.description_de || '',
                description_en: f.descEN.trim(),
                link_url: f.link.trim(),
                link_label_de: labelDE,
                link_label_en: labelEN,
                link2_url: f.link2.trim(),
                link2_label_de: label2DE,
                link2_label_en: label2EN,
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
