// Fixtures of the personal plan layout (E2). The assignment/wish split comes from the real personalPeople().
import { personalPeople } from './js/export/personal-people.js';

let id = 0;
const sh = (day, h, hours, names, o = {}) => ({
  id: ++id, start_time: `2025-07-${day}T${String(h % 24).padStart(2, '0')}:00:00`, duration: hours * 60, required: 6,
  comment_de: '', comment_en: '', is_locked: false,
  participants: names.map(([name, status = 'assigned']) => ({ name, status, added_by_admin: false })), ...o,
});
const type = (title, days, popularity = 'normal', place = 'Halle') => ({
  id: ['Küche', 'Bar', 'Kasse'].indexOf(title) + 1,
  title_de: title, title_en: title, location_de: place, location_en: place === 'Halle' ? 'Hall' : place,
  load_factor: 1, popularity, exp_min_count: 0, exp_min_level: null,
  shift_days: Object.entries(days).map(([d, shifts]) => ({ date: '2025-07-' + d, day_count: 1, shifts })),
});
const plan = { title_en: 'Summer fest', title_de: 'Sommerfest', is_multilingual: true, time_zone: 'Europe/Berlin', token: 'T', start_date: '2025-07-11', end_date: '2025-07-16', day_boundary_time: '04:00', fields: [] };
const data = (types) => ({ exported_at: '2025-07-01T10:00:00Z', plan, shift_types: types });
const item = (day, time, minutes, title, typeIds) => ({
  id: ++id, start_time: `2025-07-${day}T${time}:00`, duration: minutes, title_de: title, title_en: title, type_ids: typeIds,
});
const withProgram = (c, program) => ({ ...c, d: { ...c.d, program } });
const make = (build, extra = {}) => { id = 0; const types = build(); const d = data(types); return { d, qr: true, opts: { people: personalPeople(d), person: null }, ...extra }; };
const only = (c, person) => ({ ...c, opts: { ...c.opts, person } });

const normal = () => make(() => [
  type('Küche', { 12: [sh(12, 8, 4, [['Anna'], ['Jörg']], { comment_de: 'Schürze mitbringen', comment_en: 'Bring an apron' }), sh(12, 14, 3, [['Anna'], ['Bo']])], 13: [sh(13, 9, 4, [['Anna']])] }),
  type('Bar', { 12: [sh(12, 12, 3, [['Anna'], ['Bo']])], 13: [sh(13, 18, 6, [['Bo']])] }),
  // popular and not locked: signed up means open wish
  type('Kasse', { 12: [sh(12, 10, 2, [['Anna', 'signed_up'], ['Bo']], { })], 13: [sh(13, 16, 2, [['Anna', 'declined'], ['Cem', 'signed_up']])] }, 'popular', 'Eingang'),
]);

const many = () => make(() => {
  const dayShifts = (d) => Array.from({ length: 6 }, (_, i) => sh(d, 8 + i * 2, 2, [['Anna', i % 4 === 3 ? 'signed_up' : 'assigned']], i % 2 ? { comment_de: 'Kommentar zu dieser Schicht, etwas länger als eine Zeile', comment_en: 'Comment' } : {}));
  const days = (n) => Object.fromEntries(['11', '12', '13', '14', '15', '16'].slice(0, n).map((d) => [d, dayShifts(d)]));
  return [type('Küche', days(6)), type('Bar', { 12: [sh(12, 9, 1, [['Anna']])], 14: [sh(14, 20, 2, [['Anna']])] }, 'popular'),
    type('Kasse', { 13: [sh(13, 9, 1, [['Anna']])] }), type('Aufbau', { 13: [sh(13, 7, 1, [['Anna']])] }),
    type('Abbau', { 13: [sh(13, 21, 1, [['Anna']])] }), type('Info', { 13: [sh(13, 22, 1, [['Anna']])] })];
});

export const personalPlanCases = {
  // none, one, two, more than three (+N) and a very long title; an item of another type is left out
  program: withProgram(only(normal(), 'Anna'), [
    item('12', '09:00', 45, 'Frühstück mit der Crew', [1]), item('12', '12:30', 60, 'Eröffnung', [2]),
    item('12', '13:30', 30, 'Lesung: Ein außerordentlich langer Titel über die Geschichte des Sommerfests', [2]),
    item('12', '14:00', 30, 'Soundcheck', [1]), item('12', '14:30', 30, 'Kochshow', [1]), item('12', '15:30', 30, 'Band A', [1]),
    item('12', '16:00', 30, 'Band B', [1]), item('13', '10:00', 30, 'Nur für die Bar', [2]),
  ]),
  normal: only(normal(), 'Anna'),
  nothing: only(make(() => [type('Küche', { 12: [sh(12, 8, 4, [['Bo']]), sh(12, 10, 2, [['Dora', 'declined']])] })]), 'Dora'),
  many: only(many(), 'Anna'),
  midnight: only(make(() => [type('Bar', { 12: [sh(12, 22, 6, [['Anna']]), sh(12, 20, 3, [['Anna']]), sh(12, 1, 2, [['Anna', 'signed_up']], { start_time: '2025-07-13T01:00:00' })] }, 'normal', 'Keller')]), 'Anna'),
  english: { ...only(normal(), 'Anna'), lang: 'en' },
  all: normal(),
  longname: only(make(() => [type('Küche mit sehr langem Bereichsnamen', { 12: [sh(12, 8, 4, [['Maximilian-Alexander von Hohenzollern-Sigmaringen der Dritte'], ['x']]), sh(12, 9, 8, [['Maximilian-Alexander von Hohenzollern-Sigmaringen der Dritte']], { comment_de: 'y'.repeat(200), comment_en: 'y' })] })]), 'Maximilian-Alexander von Hohenzollern-Sigmaringen der Dritte'),
};
