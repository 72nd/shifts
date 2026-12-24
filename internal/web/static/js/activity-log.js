import { instantInZone, formatDate, formatTime, parseDateTime, dateKey, addMinutes } from './datetime.js';

/** Sentence keys (activity.*) per action; the "self" variant is used when the actor acted for themselves. */
const SENTENCES = {
    signup: ['added', 'added_self'],
    remove: ['removed', 'removed_self'],
    assigned: ['assigned', 'assigned'],
    declined: ['declined', 'declined'],
    lock: ['locked', 'locked'],
    unlock: ['unlocked', 'unlocked'],
    coordination: ['coordination_applied', 'coordination_applied'],
    shift_deleted: ['shift_deleted', 'shift_deleted'],
    shift_time: ['shift_time', 'shift_time'],
};

/**
 * State and server communication of the activity log (admin only, auth proxy only), used by the
 * plan-wide page and the per-shift dialog. The HTML renders; this class only holds the data and
 * turns an entry into texts.
 * @param {{token: string, adminToken: string, timeZone: () => string}} options
 */
export class ActivityLog {
    constructor({ token, adminToken, timeZone }) {
        this.token = token;
        this.adminToken = adminToken;
        this.timeZone = timeZone;
        this.shiftId = 0; // 0 = whole plan
        this.filter = { q: '', kind: '', others: false };
        this.entries = [];
        this.nextBefore = null;
        this.recordedSince = null;
        this.loaded = false;
        this.loading = false;
        this.loadingMore = false;
        this.error = false;
        this.request = 0; // answers of outdated requests are dropped
    }

    /** Forgets everything; the dialog calls it before it shows another shift. */
    reset(shiftId = 0) {
        this.shiftId = shiftId;
        this.filter = { q: '', kind: '', others: false };
        this.entries = [];
        this.nextBefore = null;
        this.recordedSince = null;
        this.loaded = false;
        this.error = false;
    }

    get hasFilter() {
        return !!(this.filter.q.trim() || this.filter.kind || this.filter.others);
    }

    resetFilter() {
        this.filter = { q: '', kind: '', others: false };
        return this.load();
    }

    /** Loads the newest entries (the first page) with the current filter. */
    async load(silent = false) {
        const id = ++this.request;
        if (!silent) {
            this.loading = true;
            this.error = false;
        }
        try {
            const data = await this.fetchPage(0);
            if (id !== this.request) return;
            this.entries = data.entries;
            this.nextBefore = data.next_before;
            this.recordedSince = data.recorded_since;
            this.loaded = true;
        } catch (e) {
            if (id !== this.request) return;
            console.error('activity: loading failed', e);
            if (!silent) this.error = true;
        } finally {
            if (id === this.request) this.loading = false;
        }
    }

    /** Appends the next older page. */
    async loadMore() {
        if (this.nextBefore === null || this.loadingMore) return;
        const id = this.request;
        this.loadingMore = true;
        try {
            const data = await this.fetchPage(this.nextBefore);
            if (id !== this.request) return;
            this.entries = this.entries.concat(data.entries);
            this.nextBefore = data.next_before;
        } catch (e) {
            console.error('activity: loading more failed', e);
            this.error = true;
        } finally {
            this.loadingMore = false;
        }
    }

    async fetchPage(before) {
        const sp = new URLSearchParams();
        if (this.shiftId) sp.set('shift', this.shiftId);
        if (this.filter.kind) sp.set('kind', this.filter.kind);
        if (this.filter.q.trim()) sp.set('q', this.filter.q.trim());
        if (this.filter.others) sp.set('others', '1');
        if (before) sp.set('before', before);
        const res = await fetch(`/api/plans/${this.token}/activity?${sp}`, {
            headers: { 'X-Admin-Token': this.adminToken },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    }

    // --- Texts for the template ---

    lang() {
        return window.AlpineI18n?.locale === 'en' ? 'en' : 'de';
    }

    /** The entries grouped by day (in the plan's time zone), newest first. */
    get groups() {
        const groups = [];
        for (const entry of this.entries) {
            const at = instantInZone(entry.at, this.timeZone());
            const key = at ? dateKey(at) : '';
            let group = groups[groups.length - 1];
            if (!group || group.key !== key) {
                group = {
                    key,
                    label: at ? formatDate(at, this.lang(), { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' }) : '',
                    entries: [],
                };
                groups.push(group);
            }
            group.entries.push(entry);
        }
        return groups;
    }

    /** "14:03" */
    time(entry) {
        const at = instantInZone(entry.at, this.timeZone());
        return at ? formatTime(at, this.lang()) : '';
    }

    /** ISO instant for the <time> element. */
    isoTime(entry) {
        return entry.at;
    }

    /** The user as shown: short form, or "Unknown". */
    actor(entry) {
        return entry.actor_short || AlpineI18n.t('activity.unknown_user');
    }

    /** Tooltip of the actor: the full proxy user name, or the explanation for a missing one. */
    actorTitle(entry) {
        return entry.actor || AlpineI18n.t('activity.unknown_user_hint');
    }

    /** What the user did, e.g. "hat Anna ausgetragen". */
    text(entry) {
        const keys = SENTENCES[entry.action];
        if (!keys) return entry.action;
        const key = keys[entry.self ? 1 : 0];
        const params = { name: entry.name, n: entry.count };
        if (entry.action === 'shift_time') {
            params.old = this.timeRange(entry.old_start, entry.old_duration);
            params.new = this.timeRange(entry.new_start, entry.new_duration);
        }
        return AlpineI18n.t(`activity.${key}`, params);
    }

    /** "Sa., 13.06. 18:00–20:00" (floating event time); from 24 hours on the end has its date too. */
    timeRange(start, duration) {
        const from = parseDateTime(start);
        const to = addMinutes(from, duration);
        const day = (d) => formatDate(d, this.lang(), { weekday: 'short', day: '2-digit', month: '2-digit' });
        const end = duration >= 24 * 60 ? `${day(to)} ${formatTime(to, this.lang())}` : formatTime(to, this.lang());
        return `${day(from)} ${formatTime(from, this.lang())}–${end}`;
    }

    /** "Bar, Sa 13.06. 18:00", the title in the UI language. Deleted shifts get a suffix. */
    shiftLabel(entry) {
        if (!entry.shift_id) return '';
        const de = entry.shift_title_de, en = entry.shift_title_en;
        const title = this.lang() === 'en' ? (en || de) : (de || en);
        let when = '';
        if (entry.shift_start) {
            const start = parseDateTime(entry.shift_start);
            when = `${formatDate(start, this.lang(), { weekday: 'short', day: '2-digit', month: '2-digit' })} ${formatTime(start, this.lang())}`;
        }
        const label = [title, when].filter(Boolean).join(', ');
        return entry.shift_deleted ? `${label} (${AlpineI18n.t('activity.deleted')})` : label;
    }

    /** "Recorded since 01.06.2026" */
    get recordedSinceText() {
        if (!this.recordedSince) return '';
        const at = instantInZone(this.recordedSince, this.timeZone());
        const date = formatDate(at, this.lang(), { day: '2-digit', month: '2-digit', year: 'numeric' });
        return AlpineI18n.t('activity.recorded_since', { date });
    }
}
