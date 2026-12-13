// Fixtures of the occupancy heatmap (E7): plans with coordination, day boundary 04:00.
const plan = (extra = {}) => ({
  title_en: 'Summer fest', title_de: 'Sommerfest', is_multilingual: true, time_zone: 'Europe/Berlin', token: 'T',
  day_boundary_time: '04:00', coordination_enabled: true, start_date: '2025-07-12', end_date: '2025-07-13', ...extra,
});
// start: [day, hour, minute]; names: number of sign-ups; `day` key is the logical day the shift is grouped in
const shift = (day, h, m, minutes, required, filled, o = {}) => {
  const [d, hh] = h >= 24 ? [String(+day.slice(8) + 1).padStart(2, '0'), h - 24] : [day.slice(8), h];
  return {
    start_time: `2025-07-${d}T${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`, duration: minutes, required,
    comment_de: '', comment_en: '', is_locked: false,
    participants: Array.from({ length: filled }, (_, i) => ({ name: 'P' + i, status: 'assigned' })), ...o,
  };
};
const type = (title, byDay, o = {}) => ({
  title_de: title, title_en: title, location_de: '', location_en: '', ...o,
  shift_days: Object.entries(byDay).map(([date, shifts]) => ({ date, day_count: 1, shifts })),
});
const data = (types, p = plan()) => ({ exported_at: '2025-07-01T10:00:00Z', plan: p, shift_types: types });
const D1 = '2025-07-12';
const D2 = '2025-07-13';

const normal = () => [
  type('Küche', {
    [D1]: [shift(D1, 8, 0, 240, 3, 3), shift(D1, 12, 0, 240, 3, 2), shift(D1, 16, 0, 240, 3, 1), shift(D1, 20, 0, 120, 3, 0)],
    [D2]: [shift(D2, 10, 0, 180, 2, 2), shift(D2, 13, 0, 180, 4, 3)],
  }),
  type('Bar', { [D1]: [shift(D1, 18, 0, 360, 2, 2), shift(D1, 24, 0, 240, 2, 0)], [D2]: [shift(D2, 18, 0, 240, 4, 1)] }),
  type('Kasse', { [D1]: [shift(D1, 10, 0, 480, 1, 1)], [D2]: [shift(D2, 10, 0, 480, 1, 0)] }),
];

const many = Array.from({ length: 14 }, (_, i) => type('Bereich Nummer ' + (i + 1), {
  [D1]: [shift(D1, 8 + (i % 4), 0, 240, 3, i % 4), shift(D1, 14, 0, 240, 2, (i + 1) % 3)],
  [D2]: [shift(D2, 9, 0, 300, 2, i % 3)],
}));

export const heatmapCases = {
  normal: { d: data(normal()) },
  a3: { opts: { paper: 'A3' }, d: data(normal()) },
  english: { lang: 'en', d: data(normal()) },
  // Shift from 22:00 to 01:00 and one at 01:00 (before the boundary 04:00: still the previous logical day)
  midnight: { d: data([type('Bar', { [D1]: [shift(D1, 22, 0, 180, 3, 2), shift(D1, 25, 0, 120, 2, 1), shift(D1, 18, 0, 240, 2, 2)] }), type('Küche', { [D2]: [shift(D2, 10, 0, 120, 2, 2)] })]) },
  // Parallel shifts of one type: a full one next to an empty one, and an overbooked one
  overlap: { d: data([
    type('Küche', { [D1]: [shift(D1, 10, 0, 240, 2, 2), shift(D1, 12, 0, 240, 3, 0), shift(D1, 14, 0, 120, 2, 3), shift(D1, 18, 0, 120, 2, 3)] }),
    type('Bar', { [D1]: [shift(D1, 10, 0, 120, 2, 3), shift(D1, 12, 0, 120, 2, 2)] })]) },
  many: { d: data(many, plan({ end_date: '2025-07-13' })) },
  special: { d: data([
    type('Springer', { [D1]: [shift(D1, 8, 0, 240, -1, 0), shift(D1, 12, 0, 240, -1, 5), shift(D1, 16, 0, 120, -1, 12)] }),
    type('Küche', { [D1]: [shift(D1, 8, 0, 240, 3, 3, { is_locked: true }), shift(D1, 12, 0, 240, 3, 1, { is_locked: true }), shift(D1, 16, 0, 120, 2, 0, { is_locked: true })] }),
    type('Bar', { [D1]: [shift(D1, 8, 0, 240, 2, 1), shift(D1, 10, 0, 120, -1, 4)] })]) },
  // The plan runs four days, only two have shifts
  emptyday: { d: data(normal(), plan({ start_date: '2025-07-11', end_date: '2025-07-14' })) },
  // Starts on half and quarter hours: 30 and 15 minute grids, long type title
  halfhour: { d: data([
    type('Küche', { [D1]: [shift(D1, 8, 30, 120, 2, 1), shift(D1, 10, 30, 120, 2, 2)] }),
    type('Bar mit einem sehr langen Namen für den Test', { [D1]: [shift(D1, 9, 0, 150, 2, 0)] })]) },
  // Mixed cells (12:00-14:00: one shift overbooked, another has gaps), a shift with 0 places (required = 0) with and without sign-ups
  mixed: { d: data([
    type('Küche', { [D1]: [shift(D1, 10, 0, 240, 2, 3), shift(D1, 12, 0, 240, 3, 1), shift(D1, 18, 0, 120, 2, 5)] }),
    type('Bar', { [D1]: [shift(D1, 10, 0, 120, 0, 0), shift(D1, 12, 0, 120, 0, 2), shift(D1, 14, 0, 120, 2, 2), shift(D1, 16, 0, 120, 0, 0, { is_locked: true })] })]) },
  quarter: { d: data([type('Küche', { [D1]: [shift(D1, 8, 15, 105, 2, 1), shift(D1, 10, 0, 135, 2, 2)] })]) },
  none: { d: data([type('Küche', {})]) },
};
