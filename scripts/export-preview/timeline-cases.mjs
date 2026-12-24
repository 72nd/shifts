// Fixtures of the timeline overview (E9): day boundary 04:00, no coordination needed.
const plan = (extra = {}) => ({
  title_en: 'Summer fest', title_de: 'Sommerfest', is_multilingual: true, time_zone: 'Europe/Berlin', token: 'T',
  day_boundary_time: '04:00', start_date: '2025-07-12', end_date: '2025-07-13', ...extra,
});
const NAMES = ['Anna', 'Ben', 'Carla', 'Dirk', 'Eva', 'Finn', 'Gesa', 'Hannes', 'Ida', 'Jonas', 'Kira', 'Lukas'];
// start: day, hour (>= 24: after midnight), minute; filled = number of sign-ups
const shift = (day, h, m, minutes, required, filled, o = {}) => {
  const [d, hh] = h >= 24 ? [String(+day.slice(8) + 1).padStart(2, '0'), h - 24] : [day.slice(8), h];
  return {
    start_time: `2025-07-${d}T${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`, duration: minutes, required,
    comment_de: '', comment_en: '', is_locked: false,
    participants: Array.from({ length: filled }, (_, i) => ({ name: NAMES[(i + h) % NAMES.length], status: 'assigned' })), ...o,
  };
};
const type = (title, byDay, o = {}) => ({
  title_de: title, title_en: title, location_de: 'Halle', location_en: 'Hall', ...o,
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

const item = (day, time, minutes, title, typeIds) => ({
  id: ++itemId, start_time: `${day}T${time}:00`, duration: minutes, title_de: title, title_en: title, type_ids: typeIds,
});
let itemId = 0;
// Types with ids; Bar has no shift on day 2 but program, Workshop has program only
const programData = () => ({
  ...data(normal().map((t, i) => ({ ...t, id: i + 1 })).concat({ ...type('Workshop', {}), id: 4 })),
  program: [
    item(D1, '09:00', 60, 'Frühstück mit der Crew', [1]), item(D1, '12:00', 30, 'Eröffnung', [1]),
    item(D1, '12:30', 15, 'Grußwort', [1]), item(D1, '12:45', 15, 'Kurze Ansage mit langem Titel zum Programm', [1]),
    item(D1, '19:00', 90, 'Band: Die Außerordentlichen', [2]), item(D1, '19:30', 60, 'Parallel: Lesung', [2]),
    item(D1, '23:00', 420, 'Nachtprogramm über die Tagesgrenze', [2]), item(D2, '03:30', 30, 'Spät', [2]),
    item(D2, '11:00', 120, 'Siebdruck für Anfänger:innen', [4]), item(D2, '15:00', 60, 'Ohne Bereich', []),
    item(D2, '12:00', 60, 'Kassensturz', [3]),
  ],
});

export const timelineCases = {
  program: { d: programData() },
  programa3: { opts: { paper: 'A3', names: true, axis: 'common' }, d: programData() },
  normal: { d: data(normal()) },
  a3: { opts: { paper: 'A3' }, d: data(normal()) },
  english: { lang: 'en', d: data(normal()) },
  names: { opts: { names: true }, d: data(normal()) },
  namesa3: { opts: { names: true, paper: 'A3' }, d: data(normal()) },
  // Shift 22:00-01:00, one 01:00-03:00 (before the boundary 04:00: still the previous logical day), one 18:00-22:00
  midnight: { d: data([type('Bar', { [D1]: [shift(D1, 22, 0, 180, 3, 2), shift(D1, 25, 0, 120, 2, 1), shift(D1, 18, 0, 240, 2, 2)] }), type('Küche', { [D2]: [shift(D2, 10, 0, 120, 2, 2)] })]) },
  // Overlapping shifts of one type in several lanes
  overlap: { opts: { names: true }, d: data([
    type('Küche', { [D1]: [shift(D1, 10, 0, 240, 2, 2), shift(D1, 12, 0, 240, 3, 0), shift(D1, 14, 0, 120, 2, 3), shift(D1, 11, 0, 360, 2, 1), shift(D1, 18, 0, 120, 2, 3)] }),
    type('Bar', { [D1]: [shift(D1, 10, 0, 120, 2, 3), shift(D1, 12, 0, 120, 2, 2)] })]) },
  many: { d: data(many) },
  // locked, unlimited, overbooked, very short shifts (10 and 15 min), a shift right next to a short one
  special: { opts: { names: true }, d: data([
    type('Springer', { [D1]: [shift(D1, 8, 0, 240, -1, 0), shift(D1, 12, 0, 240, -1, 5), shift(D1, 16, 0, 120, -1, 12)] }),
    type('Küche', { [D1]: [shift(D1, 8, 0, 240, 3, 3, { is_locked: true }), shift(D1, 12, 0, 240, 3, 1, { is_locked: true }), shift(D1, 16, 0, 120, 2, 0, { is_locked: true })] }),
    type('Bar', { [D1]: [shift(D1, 8, 0, 240, 2, 1), shift(D1, 10, 0, 10, 2, 1), shift(D1, 11, 0, 15, 2, 0), shift(D1, 11, 30, 15, 2, 2), shift(D1, 12, 0, 45, 2, 3, { is_locked: true }), shift(D1, 14, 0, 120, 2, 3)] })]) },
  // The plan runs four days, only two have shifts
  emptyday: { d: data(normal(), plan({ start_date: '2025-07-11', end_date: '2025-07-14' })) },
  // Half and quarter hour starts, long type title
  halfhour: { d: data([
    type('Küche', { [D1]: [shift(D1, 8, 30, 120, 2, 1), shift(D1, 10, 30, 120, 2, 2)] }),
    type('Bar mit einem sehr langen Namen für den Test', { [D1]: [shift(D1, 9, 15, 150, 2, 0)] })]) },
  // Long day (06:00 to 04:00) on A4: narrow hours
  longday: { d: data([type('Küche', { [D1]: [shift(D1, 6, 0, 120, 2, 1), shift(D1, 8, 0, 120, 2, 2), shift(D1, 23, 0, 300, 2, 1), shift(D1, 27, 0, 60, 2, 0)] }), type('Bar', { [D1]: [shift(D1, 7, 0, 1260, 1, 1)] })]) },
  // Fill edge inside the number (1/4, 1/3), overbooked bars with names and a lock, required = 0, many names in narrow bars
  partial: { opts: { names: true }, d: data([
    type('Küche', { [D1]: [shift(D1, 8, 0, 180, 4, 1), shift(D1, 12, 0, 180, 3, 1), shift(D1, 16, 0, 90, 4, 2), shift(D1, 18, 0, 60, 4, 1)] }),
    type('Bar', { [D1]: [shift(D1, 8, 0, 120, 2, 4), shift(D1, 11, 0, 120, 2, 3, { is_locked: true }), shift(D1, 14, 0, 60, 2, 3), shift(D1, 16, 0, 120, 0, 0), shift(D1, 18, 0, 120, 0, 2)] }),
    type('Kasse', { [D1]: [shift(D1, 8, 0, 30, 6, 6), shift(D1, 9, 0, 45, 6, 6), shift(D1, 10, 0, 90, 6, 6), shift(D1, 12, 0, 150, 12, 12)] })]) },
  // Common axis: day 1 runs 08:00-04:00, day 2 only 10:00-21:00
  axiscommon: { opts: { axis: 'common' }, d: data(normal()) },
  axiscommona3: { opts: { axis: 'common', paper: 'A3', names: true }, d: data(normal()) },
  // Short days that should share one page
  shortdays: { opts: { axis: 'common' }, d: data([type('Küche', Object.fromEntries(['11', '12', '13', '14', '15', '16'].map((d) => ['2025-07-' + d, [shift('2025-07-' + d, 10, 0, 240, 2, 1), shift('2025-07-' + d, 15, 0, 180, 2, 2)]]))), type('Bar', Object.fromEntries(['11', '12', '13', '14', '15', '16'].map((d) => ['2025-07-' + d, [shift('2025-07-' + d, 12, 0, 300, 3, d % 3)]])))], plan({ start_date: '2025-07-11', end_date: '2025-07-16' })) },
  none: { d: data([type('Küche', {})]) },
};
