// Read-only lines of the coordination values a participant may see (fields with visible_to_participants).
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
    const text = (de, en) => (locale === 'en' ? en || de : de || en) || '';
    const lines = [];
    for (const f of plan.fields || []) {
        if (f.editable_by !== 'admin' || !f.visible_to_participants) continue;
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
