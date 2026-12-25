// Fixtures of the matrix layout (E6): export data with person fields and stored people.
const fields = [
  { id: 1, kind: 'choice', label_de: 'Erfahrung', label_en: 'Experience', editable_by: 'admin', required: false, options: [{ id: 'a', de: 'Neu', en: 'New' }, { id: 'b', de: 'Erfahren', en: 'Experienced' }, { id: 'c', de: 'Profi', en: 'Pro' }] },
];
const plan = (extra = {}, f = fields) => ({
  title_en: 'Summer fest', title_de: 'Sommerfest', is_multilingual: true, time_zone: 'Europe/Berlin', token: 'T',
  day_boundary_time: '04:00', experience_field_id: f.length ? 1 : null, coordination_enabled: true, fields: f, ...extra,
});
let id = 0;
const shift = (day, h, hours, required, names, o = {}) => ({
  id: ++id, start_time: `2025-07-${String(day).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00`, duration: hours * 60, required,
  comment_de: '', comment_en: '', is_locked: false,
  participants: names.map(([name, status = 'assigned']) => ({ name, status, added_by_admin: false })), ...o,
});
const type = (title, shifts, o = {}) => ({ title_de: title, title_en: title, location_de: '', location_en: '', load_factor: 1, popularity: 'normal', exp_needs: [], shift_days: [{ date: '2025-07-12', day_count: 1, shifts }], ...o });
const person = (name, lvl) => ({ name, available_from: null, available_until: null, target_minutes: null, prefers_long_days: false, values: lvl ? { 1: lvl } : {} });
const people = [person('Anna', 'c'), person('Jörg', 'a'), person('Bo', 'b'), person('Eva', 'c'), person('Dan')];
const data = (types, p = plan(), ppl = people) => ({ exported_at: '2025-07-01T10:00:00Z', plan: p, shift_types: types, people: ppl });

const base = () => {
  id = 0;
  return [
    type('Küche', [shift(12, 8, 4, 3, [['Anna'], ['Jörg']]), shift(12, 12, 4, 2, [['Bo'], ['Eva']]), shift(13, 8, 4, 4, [['Jörg']]), shift(14, 8, 4, 2, [])], { load_factor: 1.5, popularity: 'popular', exp_needs: [{ level: 'b', count: 2 }] }),
    type('Bar', [shift(12, 18, 6, 3, [['Bo'], ['Dan'], ['Eva']]), shift(13, 18, 8, 2, [['Bo', 'signed_up'], ['Dan', 'signed_up'], ['Anna', 'signed_up']], { popularity: 'popular' })], { popularity: 'very_popular' }),
    type('Springer', [shift(12, 10, 4, -1, [['Anna']]), shift(13, 10, 4, -1, [])], { popularity: 'auto' }),
    type('Kasse', [shift(14, 10, 2, 1, [['Eva']])], { exp_needs: [{ level: 'b', count: 1 }, { level: 'c', count: 1 }] }),
  ];
};
const manyDays = () => {
  id = 0;
  const days = Array.from({ length: 16 }, (_, i) => 10 + i);
  return [
    type('Küche', days.flatMap((d, i) => [shift(d, 8, 4, 3, i % 3 ? [['Anna']] : [['Anna'], ['Jörg'], ['Bo']]), shift(d, 12, 4, 2, [])]), { load_factor: 1.5, exp_needs: [{ level: 'b', count: 1 }] }),
    type('Bar', days.filter((d) => d % 2).map((d) => shift(d, 18, 6, 4, [['Dan'], ['Eva']])), { popularity: 'popular' }),
    type('Kasse mit einem sehr langen Namen für den Test', days.map((d) => shift(d, 10, 2, 1, [['Eva']]))),
  ];
};

export const matrixCases = {
  normal: { d: data(base()), opts: { paper: 'A4' } },
  many_a4: { d: data(manyDays()), opts: { paper: 'A4' } },
  many_a3: { d: data(manyDays()), opts: { paper: 'A3' } },
  english: { d: data(base()), lang: 'en' },
  no_coordination: { d: data(base(), plan({ coordination_enabled: false, experience_field_id: null }, []), []) },
  empty_types: { d: data([type('Küche', []), type('Bar', [])]) },
  gaps: { d: data([type('Küche', [shift(12, 8, 4, 3, [['Anna']]), shift(14, 8, 4, 2, [['Bo'], ['Eva']])]), type('Bar', [shift(13, 18, 4, 2, [])])].map((x) => x)) },
  zero_required: { d: data([type('Küche', [shift(12, 8, 4, 0, []), shift(13, 8, 4, 2, [['Anna']])]), type('Bar', [shift(12, 18, 4, 0, [['Bo']])])]) },
  single_type: { d: data([type('Küche', [shift(12, 8, 4, 3, [['Anna']]), shift(13, 8, 4, 2, [])])]) },
  single_day: { d: data([type('Küche', [shift(12, 8, 4, 3, [['Anna']])]), type('Bar', [shift(12, 18, 4, 2, [])])]) },
  no_requirements: { d: data([type('Küche', [shift(12, 8, 4, 3, [['Anna']]), shift(13, 8, 4, 2, [])]), type('Bar', [shift(12, 18, 4, 2, [])])], plan({}, []), []) },
  midnight: { d: data([type('Bar', [shift(12, 22, 3, 3, [['Anna']]), shift(13, 1, 3, 2, [['Bo']]), shift(13, 3, 2, 2, [])]), type('Küche', [shift(13, 10, 2, 2, [['Eva']])])]) },
};
