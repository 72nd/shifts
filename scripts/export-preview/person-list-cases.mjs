// Fixtures of the person list layout (E5): export data with person fields and stored people.
const lab = (de, en) => ({ label_de: de, label_en: en });
const fields = [
  { id: 1, kind: 'choice', ...lab('Erfahrung', 'Experience'), editable_by: 'admin', required: false, options: [{ id: 'a', de: 'Neu', en: 'New' }, { id: 'b', de: 'Erfahren', en: 'Experienced' }, { id: 'c', de: 'Profi', en: 'Pro' }] },
  { id: 2, kind: 'choice', ...lab('Ernährung', 'Diet'), editable_by: 'participant', required: false, options: [{ id: 'v', de: 'vegan', en: 'vegan' }, { id: 'o', de: 'alles', en: 'anything' }] },
  { id: 3, kind: 'boolean', ...lab('Führerschein', "Driver's licence"), editable_by: 'participant', required: false, options: [] },
  { id: 4, kind: 'number', ...lab('T-Shirt-Größe', 'Shirt size'), editable_by: 'participant', required: false, options: [] },
  { id: 5, kind: 'text', ...lab('Anmerkung', 'Note'), editable_by: 'participant', required: false, options: [] },
];
const plan = (extra = {}, f = fields) => ({
  title_en: 'Summer fest', title_de: 'Sommerfest', is_multilingual: true, time_zone: 'Europe/Berlin', token: 'T',
  day_boundary_time: '04:00', experience_field_id: f.length ? 1 : null, default_target_minutes: 480,
  min_rest_minutes: 60, max_day_minutes: 600, fields: f, ...extra,
});
let id = 0;
const shift = (day, h, hours, names, o = {}) => ({
  id: ++id, start_time: `2025-07-${day}T${String(h).padStart(2, '0')}:00:00`, duration: hours * 60, required: 6,
  comment_de: '', comment_en: '', is_locked: false,
  participants: names.map(([name, status = 'assigned']) => ({ name, status, added_by_admin: false })), ...o,
});
const type = (title, shifts, factor = 1) => ({ title_de: title, title_en: title, location_de: '', location_en: '', load_factor: factor, popularity: 'normal', exp_min_count: 0, exp_min_level: null, shift_days: [{ date: '2025-07-12', day_count: 1, shifts }] });
const data = (types, p = plan(), people = []) => ({ exported_at: '2025-07-01T10:00:00Z', plan: p, shift_types: types, people });
const person = (name, v = {}, o = {}) => ({ name, available_from: null, available_until: null, target_minutes: null, prefers_long_days: false, values: v, ...o });

const base = () => {
  id = 0;
  return [
    type('Küche', [shift(12, 8, 4, [['Anna'], ['Jörg'], ['Bo'], ['Çağla', 'declined']]), shift(12, 12, 4, [['Anna'], ['Dan', 'signed_up']]), shift(13, 8, 4, [['Jörg'], ['Eva']])]),
    type('Bar', [shift(12, 10, 3, [['Anna'], ['Fritz']]), shift(12, 18, 6, [['Bo'], ['Fritz'], ['Eva']]), shift(13, 18, 8, [['Bo']])], 1.5),
  ];
};
const people = [
  person('Anna', { 1: 'c', 2: 'v', 3: true, 4: 38, 5: 'Kann erst ab Mittag, bringt eigene Messer mit' }, { target_minutes: 600 }),
  person('Jörg', { 1: 'a', 2: 'o' }, { available_from: '2025-07-12T10:00:00', available_until: '2025-07-13T14:00:00' }),
  person('Bo', { 1: 'b', 3: true }, { target_minutes: 900 }),
  person('Çağla', { 1: 'b', 2: 'v', 4: 42 }),
  person('Eva', { 2: 'o', 5: 'x' }),
  person('Fritz', { 1: 'a' }, { available_until: '2025-07-12T20:00:00' }),
];

const many = () => {
  id = 0;
  const names = Array.from({ length: 70 }, (_, i) => 'Person ' + String(i + 1).padStart(2, '0'));
  return [type('Küche', names.map((n, i) => shift(12 + (i % 2), 6 + (i % 10), 1 + (i % 4), [[n], [names[(i * 7) % 70]]])), 1)];
};

export const personListCases = {
  normal: { d: data(base(), plan(), people), opts: { sort: 'name' } },
  by_load: { d: data(base(), plan(), people), opts: { sort: 'load' } },
  many: { d: data(many(), plan(), names70()), opts: { sort: 'load' } },
  no_fields: { d: data(base(), plan({}, []), people.map((p) => ({ ...p, values: {} }))) },
  fields_off: { d: data(base(), plan(), people), opts: { withFields: false } },
  english: { d: data(base(), plan(), people), lang: 'en' },
  a3: { d: data(base(), plan(), people), opts: { paper: 'A3' } },
  a3_many: { d: data(many(), plan(), names70()), opts: { sort: 'load', paper: 'A3' } },
  empty: { d: data([type('Küche', [], [])], plan(), []) },
  long_names: { d: data([type('Küche', [shift(12, 8, 4, [['Maximilian-Alexander von Hohenzollern-Sigmaringen der Dritte'], ['x'.repeat(60)], ['Anna'], ['Jörg']])])], plan(), [
    person('Anna', { 5: 'y'.repeat(200), 2: 'v' }), person('Jörg', { 1: 'c' }, { available_from: '2025-07-11T10:00:00' })]) },
  warnings: { d: data([
    type('Küche', [shift(12, 8, 6, [['Anna'], ['Bo']]), shift(12, 10, 4, [['Anna'], ['Bo']]), shift(12, 15, 3, [['Anna']]), shift(12, 18, 3, [['Anna'], ['Bo']]), shift(12, 21, 1, [['Anna'], ['Bo']])]),
    type('Bar', [shift(12, 8, 2, [['Anna'], ['Dan']]), shift(13, 8, 3, [['Dan']]), shift(13, 11, 3, [['Dan']])], 2)], plan(), [
    person('Anna', { 1: 'c' }, { target_minutes: 120 }), person('Bo', { 1: 'a' }, { available_until: '2025-07-12T16:00:00' }), person('Dan', {}, { target_minutes: 240 })]) },
};
function names70() {
  return Array.from({ length: 70 }, (_, i) => person('Person ' + String(i + 1).padStart(2, '0'), { 1: 'abc'[i % 3], 2: i % 2 ? 'v' : 'o', 3: i % 3 === 0, 4: 30 + i % 15 }, i % 5 === 0 ? { target_minutes: 360 } : {}));
}
