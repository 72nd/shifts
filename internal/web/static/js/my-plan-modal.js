// "My shifts" dialog for participants (no admin login): shows which shifts a nickname has in the plan and
// downloads or shares the personal PDF sheet. The person is identified by nickname only; the name is chosen here.
//
// Who "I" am (also marks the own shifts in all views), first non-empty wins: the name from the authenticating
// proxy (<meta name="auth-nickname">), the name last entered for this plan (`my_name_<token>`), the name last
// used to sign up anywhere.

import { Modal } from './modal.js';
import { buildModel } from './coordinate/model.js';
import { personKey } from './stats/compute.js';
import { Combobox } from './combobox.js';
import { visibleFieldValues } from './field-values.js';
import { buildPersonalPdf, canSharePdf, sharePdf } from './export/personal-download.js';
import { downloadBlob } from './export/common.js';
import { parseDateTime, addMinutes, formatTime, formatDate } from './datetime.js';

function read(key) {
    try {
        return (localStorage.getItem(key) || '').trim();
    } catch (e) {
        return '';
    }
}

/** Remembers the name for this plan (called after joining a shift and after a download). */
export function rememberMyName(planToken, name) {
    try {
        localStorage.setItem('my_name_' + planToken, name.trim());
    } catch (e) { /* storage unavailable */ }
}

/** Behind an auth proxy the proxy user, else the name this browser last entered; empty if unknown. */
export function resolveMyName(planToken) {
    return (document.querySelector('meta[name="auth-nickname"]')?.content || '').trim()
        || read('my_name_' + planToken)
        || read('last_participant_name');
}

export class MyPlanModal extends Modal {
    /**
     * @param {string} planToken
     * @param {object} env access to the plan view: `types()` shift types, `typeTitle(type)`, `locale()`,
     *   `plan()`, `collaborative()`, `onName(name)` called when the name was used for a download
     */
    constructor(planToken, env) {
        super('my_plan_modal');
        this.planToken = planToken;
        this.env = env;
        this.box = new Combobox({
            id: 'my_plan_name', freeText: true,
            labelKey: 'shift_plans.view.my_plan_name', placeholderKey: 'shift_plans.view.my_plan_name_placeholder',
        });
        this.busy = false;
        this.error = '';
        this.share = canSharePdf();
        this.prepared = null; // { key, file } built ahead, so that one tap can share it
        this.wantedKey = ''; // key() of the PDF that is being or was last prepared
        this.prepareTimer = null;
        this.builds = 0; // only the newest build may end the busy state
        this.opened = 0;
        this.lookupName = ''; // name the looked up values belong to
        this.known = null; // answer of the people lookup for that name
        this.lookupTimer = null;
    }

    /** The chosen name (what is typed in the combobox). */
    get name() {
        return this.box.query;
    }

    open() {
        this.box.names = Object.freeze(this.names());
        this.box.set(resolveMyName(this.planToken));
        this.error = '';
        this.prepared = null; // the shifts may have changed since
        this.opened++;
        this.lookupName = '';
        this.known = null;
        super.open();
    }

    /** Fetches the coordination values of the chosen name, shortly after typing stops. */
    loadValues(name) {
        const plan = this.env.plan();
        if (name === this.lookupName) return;
        this.lookupName = name;
        this.known = null;
        clearTimeout(this.lookupTimer);
        const visible = plan?.coordination_enabled && (plan.fields || []).some((f) => f.visible_to_participants);
        if (!name || !visible) return;
        this.lookupTimer = setTimeout(async () => {
            try {
                const response = await fetch(`/api/plans/${this.planToken}/people/lookup?name=${encodeURIComponent(name)}`);
                const known = response.ok ? await response.json() : null;
                if (name === this.lookupName) this.known = known;
            } catch (e) { /* the lines are left out; shifts and PDF work without them */ }
        }, 300);
    }

    /** Read-only coordination values of the chosen name (nothing for a name the plan does not know). */
    coordinationValues() {
        if (!this.known || (!this.known.exists && this.rows().length === 0)) return [];
        return visibleFieldValues(this.env.plan(), this.known.values, this.env.locale(),
            { yes: AlpineI18n.t('coord.yes'), no: AlpineI18n.t('coord.no') });
    }

    /** Distinct names signed up in the plan (declined excluded; they are visible to every visitor anyway). */
    names() {
        const seen = new Map();
        for (const type of this.env.types()) {
            for (const shift of type.shifts || []) {
                for (const p of shift.participants || []) {
                    const n = (p.name || '').trim();
                    if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
                }
            }
        }
        return [...seen.values()].sort((a, b) => a.localeCompare(b, this.env.locale()));
    }

    /** The shifts of the chosen name (case-insensitive like the server), sorted by start, ready to display. */
    rows() {
        const wanted = this.name.trim().toLowerCase();
        if (!wanted) return [];
        const locale = this.env.locale();
        const collaborative = this.env.collaborative();
        // Einsatz or open wish: the rule of the coordination (a locked shift decides every sign-up).
        const model = collaborative ? buildModel(this.env.plan(), this.env.types(), []) : null;
        const key = personKey(this.name);
        const rows = [];
        for (const type of this.env.types()) {
            for (const shift of type.shifts || []) {
                const mine = (shift.participants || []).find((p) => (p.name || '').trim().toLowerCase() === wanted);
                if (!mine) continue;
                const start = parseDateTime(shift.start_time);
                if (!start) continue;
                const end = addMinutes(start, shift.duration || 0);
                rows.push({
                    id: shift.id,
                    sort: shift.start_time,
                    minutes: shift.duration || 0,
                    day: formatDate(shift.start_time, locale, { weekday: 'short', day: '2-digit', month: '2-digit' }),
                    time: `${formatTime(start, locale)} – ${formatTime(end, locale)}`,
                    title: this.env.typeTitle(type),
                    open: !!model?.shifts.get(shift.id)?.wishes.includes(key),
                });
            }
        }
        return rows.sort((a, b) => a.sort.localeCompare(b.sort));
    }

    /** "3 shifts, 7.5 hours" */
    summary() {
        const rows = this.rows();
        const hours = new Intl.NumberFormat(this.env.locale(), { maximumFractionDigits: 1 })
            .format(rows.reduce((sum, r) => sum + r.minutes, 0) / 60);
        const key = rows.length === 1 ? 'my_plan_summary_one' : 'my_plan_summary';
        return AlpineI18n.t('shift_plans.view.' + key, { count: rows.length, hours });
    }

    /** "2 assigned, 1 open", only in collaborative plans where some shift is still open. */
    split() {
        if (!this.env.collaborative()) return '';
        const rows = this.rows();
        const wishes = rows.filter((r) => r.open).length;
        if (wishes === 0) return '';
        return AlpineI18n.t('shift_plans.view.my_plan_split', { assigned: rows.length - wishes, wishes });
    }

    get canDownload() {
        return !this.busy && this.rows().length > 0;
    }

    /** Identifies what the PDF would contain; empty if there is nothing to print. */
    key() {
        const rows = this.rows();
        if (rows.length === 0) return '';
        return JSON.stringify([this.opened, this.name.trim(), this.env.locale(), rows]);
    }

    /** True once the PDF for the current choice is built. */
    get ready() {
        return !!this.prepared && this.prepared.key === this.key();
    }

    /**
     * Touch devices: builds the PDF as soon as a name is chosen. Sharing is only allowed right after a tap, so the
     * file has to exist before the tap.
     */
    prepare(key) {
        if (!this.share || !key || key === this.wantedKey || !document.getElementById(this.modalId)?.open) return;
        this.wantedKey = key;
        clearTimeout(this.prepareTimer);
        this.prepareTimer = setTimeout(() => this.build(key), 300);
    }

    /** Builds the PDF of the chosen name into `prepared`; on failure `error` says why. */
    async build(key) {
        const name = this.name.trim();
        const build = ++this.builds;
        this.busy = true;
        this.error = '';
        try {
            const locale = this.env.locale();
            const file = await buildPersonalPdf(this.planToken, name, locale === 'en' ? 'en' : 'de');
            if (build === this.builds) this.prepared = { key, file };
        } catch (e) {
            if (build !== this.builds) return;
            const messageKey = e.code === 'empty' ? 'my_plan_empty' : 'my_plan_error';
            this.error = AlpineI18n.t('shift_plans.view.' + messageKey, { name, detail: e.message });
        } finally {
            if (build === this.builds) this.busy = false;
        }
    }

    /** The name was used for a PDF: remember it and mark its shifts. */
    useName() {
        const name = this.name.trim();
        rememberMyName(this.planToken, name);
        this.env.onName(name);
    }

    async download() {
        if (!this.canDownload) return;
        // also retries after a failed preparation
        if (!this.ready) await this.build(this.key());
        if (!this.ready) return;
        downloadBlob(this.prepared.file, this.prepared.file.name);
        this.useName();
    }

    /** Must reach navigator.share without waiting for anything else. */
    async sharePdf() {
        if (!this.ready) return;
        const shared = sharePdf(this.prepared.file);
        this.useName();
        await shared;
    }
}
