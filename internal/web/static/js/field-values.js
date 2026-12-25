// Read-only lines of coordination values: what a participant may see (fields with visible_to_participants)
// and, for admins, everything stored about a person.
import { parseDateTime, formatDate, formatTime } from './datetime.js';

// Pure function, no DOM, no Alpine.

/**
 * @param {object} plan  plan with fields and coordination_enabled
 * @param {object} values  field ID -> value, as returned by /people/lookup
 * @param {string} locale  "de" or "en"
 * @param {{yes: string, no: string}} words
 * @returns {{id: number, label: string, value: string}[]}  yes/no fields always, others only when set
 */
export function visibleFieldValues(plan, values, locale, words) {
    if (!plan?.coordination_enabled) return [];
    const fields = (plan.fields || []).filter((f) => f.editable_by === 'admin' && f.visible_to_participants);
    return fieldLines(fields, values, locale, words);
}

/**
 * Everything stored about a person: attendance, target hours, preference and all fields.
 * @param {object} plan  plan with fields and attendance_mode
 * @param {object} person  entry of GET /people
 * @param {string} locale  "de" or "en"
 * @param {(key: string) => string} t  texts of the "coord" namespace
 * @returns {{id: number|string, label: string, value: string}[]}
 */
export function personLines(plan, person, locale, t) {
    const lines = [];
    const moment = (value) => {
        const date = parseDateTime(value);
        return date ? `${formatDate(date, locale, { weekday: 'short', day: '2-digit', month: '2-digit' })} ${formatTime(date, locale)}` : '';
    };
    const add = (id, key, value) => value && lines.push({ id, label: t(key), value });
    if (plan.attendance_mode !== 'off') {
        add('from', 'present_from', moment(person.available_from));
        add('until', 'present_until', moment(person.available_until));
    }
    if (person.target_minutes != null) add('target', 'target_hours', new Intl.NumberFormat(locale).format(person.target_minutes / 60));
    if (person.prefers_long_days) add('long_days', 'prefers_long_days', t('yes'));
    return lines.concat(fieldLines(plan.fields || [], person.values, locale, { yes: t('yes'), no: t('no') }));
}

/** Yes/no fields always, others only when set. */
function fieldLines(fields, values, locale, words) {
    const text = (de, en) => (locale === 'en' ? en || de : de || en) || '';
    const lines = [];
    for (const f of fields) {
        const v = values?.[f.id];
        let value = '';
        if (f.kind === 'boolean') value = v ? words.yes : words.no;
        else if (v === undefined || v === null || v === '') continue;
        else if (f.kind === 'choice') {
            const o = (f.options || []).find((x) => x.id === v);
            value = o ? text(o.de, o.en) : '';
        } else if (f.kind === 'number') value = new Intl.NumberFormat(locale).format(v);
        else value = String(v);
        if (value) lines.push({ id: f.id, label: text(f.label_de, f.label_en), value });
    }
    return lines;
}
