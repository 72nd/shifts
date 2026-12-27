// Fixed example data for layout reviews. Add a case when a new situation needs checking.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const S = process.env.STATIC;
globalThis.window = { location: { origin: 'https://shifts.example' } };
const { buildPoster } = await import('./js/export/poster.js');
const { buildOpenShifts } = await import('./js/export/open-shifts.js');
const { buildShiftList } = await import('./js/export/shift-list.js');
const { buildPersonalPlan } = await import('./js/export/personal-plan.js');
const { personalPlanCases } = await import('./personal-plan-cases.mjs');
const { buildPersonList } = await import('./js/export/person-list.js');
const { personListCases } = await import('./person-list-cases.mjs');
const { buildMatrix } = await import('./js/export/matrix.js');
const { matrixCases } = await import('./matrix-cases.mjs');
const { buildHeatmap } = await import('./js/export/heatmap.js');
const { heatmapCases } = await import('./heatmap-cases.mjs');
const { buildTimeline } = await import('./js/export/timeline.js');
const { timelineCases } = await import('./timeline-cases.mjs');
const pdfMake = require(S + '/vendor/pdfmake/pdfmake.min.js');
pdfMake.addVirtualFileSystem(require(S + '/vendor/pdfmake/vfs_fonts.js'));
const messages = { de: JSON.parse(fs.readFileSync(S + '/i18n/de.json')), en: JSON.parse(fs.readFileSync(S + '/i18n/en.json')) };
const logo = fs.readFileSync(S + '/img/favicon.svg', 'utf8');

const mk = (h, req, names, c = '', extra = {}) => ({
  start_time: `2025-07-12T${String(h % 24).padStart(2, '0')}:00:00`, duration: 120, required: req,
  comment_de: c, comment_en: c, participants: names.map((n) => ({ name: n, status: 'assigned' })), ...extra,
});
const plan = { title_en: 'Summer fest', title_de: 'Sommerfest', is_multilingual: true, time_zone: 'Europe/Berlin', token: 'T' };
const type = (title, shifts, days = ['2025-07-12']) => ({
  title_de: title, title_en: title, location_de: 'Halle', location_en: 'Hall',
  shift_days: days.map((date) => ({ date, day_count: 1, shifts })),
});
const data = (types, token) => ({ exported_at: '2025-07-01T10:00:00Z', plan: token ? { ...plan, token } : plan, shift_types: types });

const cases = {
  normal: { d: data([type('Küche', [mk(8, 3, ['Anna', 'Jörg']), mk(10, 2, ['Bo'], 'Aufbau Küche, bitte Schürze'), mk(12, 4, []), mk(14, 3, ['Çağla', 'Dan', 'Eva'])], ['2025-07-12', '2025-07-13']), type('Bar', [mk(18, 2, ['Fritz'])], ['2025-07-13'])]), qr: true },
  names: { d: data([type('Küche', [mk(8, 8, ['Maximilian-Alexander von Hohenzollern', 'Bo', 'Christopher', 'Wolfgang Amadeus Mozart', 'Supercalifragilisticexpialidocious_Nickname_ohne_Leerzeichen_lang', 'x'.repeat(100), 'Jörg', 'Anna']), mk(10, 3, ['Äöü Schmidt-Müller'])])]) },
  many: { d: data([type('Küche', [mk(8, 30, Array.from({ length: 12 }, (_, i) => 'Person' + i)), ...Array.from({ length: 16 }, (_, i) => mk(10 + i, 3, ['A' + i]))])]) },
  overflow: { d: data([type('Küche', [mk(8, 30, ['Anna']), ...Array.from({ length: 16 }, (_, i) => mk(10 + i, 3, ['A' + i]))], ['2025-07-12', '2025-07-13']), type('Bar', [mk(18, 2, ['Fritz'])], ['2025-07-13'])]), qr: true },
  unlimited: { d: data([type('Springer', [mk(8, -1, []), mk(10, -1, ['Anna', 'Bo', 'Cem']), mk(12, -1, Array.from({ length: 8 }, (_, i) => 'P' + i)), mk(14, -1, Array.from({ length: 11 }, (_, i) => 'Q' + i)), mk(16, 3, ['Eva'])])]) },
  special: { d: data([type('Küche', [mk(8, 3, ['Anna', 'Bo']), mk(10, 4, ['Jörg', 'Çağla'], '', { is_locked: true }), mk(12, -1, ['Max', 'Moritz', 'Lena']), mk(14, -1, []), mk(16, 6, ['A', 'B', 'C', 'D', 'E', 'F'], '', { is_locked: true })])]) },
  placeholder: { d: data([type('Küche', [mk(8, 0, [], 'Anlieferung Getränke'), mk(10, 3, ['Anna']), mk(12, 0, ['Bo'])])]) },
  english: { d: data([type('Kitchen', [mk(8, 3, ['Anna']), mk(10, 2, [], 'Set-up')])]), lang: 'en' },
  empty: { d: data([type('Küche', [], [])]) },
  qrlong: { qr: true, d: data([type('Küche', [mk(8, 3, ['Anna', 'Jörg']), mk(10, 2, ['Bo'])], ['2025-07-12'])], 'Xk3pQ9vLmN2rT7wYbZ4aHc8dFgJe5uSi6oBnVx1KqRtMyW0zAlPhDcEfGjU') },
};

const days = ['2025-07-11', '2025-07-12', '2025-07-13', '2025-07-14'];
const openCases = {
  normal: { qr: true, d: data([
    type('Küche', [mk(8, 3, ['Anna', 'Jörg']), mk(10, 2, [], 'Aufbau Küche, bitte Schürze mitbringen und früh kommen, sonst wird es eng'), mk(12, 4, ['A', 'B', 'C', 'D']), mk(14, 3, ['Çağla']), mk(16, -1, []), mk(18, 2, [], '', { is_locked: true })], ['2025-07-12', '2025-07-13']),
    type('Bar', [mk(18, 2, ['Fritz']), mk(20, 6, ['x'])], ['2025-07-13'])]) },
  many: { qr: true, d: data([
    type('Küche', Array.from({ length: 9 }, (_, i) => mk(8 + i, 3, i % 3 ? ['Anna'] : [])), days),
    type('Bar', Array.from({ length: 6 }, (_, i) => mk(14 + i, 2, [])), days)]) },
  names: { d: data([type('Küche mit sehr langem Bereichsnamen', [mk(8, 12, ['Maximilian-Alexander von Hohenzollern', 'Bo', 'Christopher', 'Wolfgang Amadeus Mozart', 'Supercalifragilisticexpialidocious_Nickname_lang', 'x'.repeat(100), 'Jörg', 'Anna']), mk(10, 3, [], 'y'.repeat(200))])]) },
  english: { qr: true, lang: 'en', d: data([type('Kitchen', [mk(8, 3, ['Anna']), mk(10, 2, [], 'Set-up')], ['2025-07-12', '2025-07-13'])]) },
  none: { d: data([type('Küche', [mk(8, 2, ['A', 'B']), mk(10, -1, []), mk(12, 3, [], '', { is_locked: true })])]) },
};

const slDays = ['2025-07-11', '2025-07-12', '2025-07-13', '2025-07-14'];
const shiftListCases = {
  normal: { d: data([
    type('Küche', [mk(8, 3, ['Anna', 'Jörg']), mk(10, 2, ['Bo', 'Çağla'], 'Aufbau Küche, bitte Schürze'), mk(12, 4, []), mk(14, 3, ['Çağla', 'Dan', 'Eva'])], ['2025-07-12', '2025-07-13']),
    type('Bar', [mk(18, 2, ['Fritz'])], ['2025-07-13'])]) },
  many: { d: data([
    type('Küche', Array.from({ length: 9 }, (_, i) => mk(8 + i, 3, i % 3 ? ['Anna', 'Bo'] : [], i % 2 ? 'Kommentar ' + i : '')), slDays),
    type('Bar', Array.from({ length: 6 }, (_, i) => mk(14 + i, 2, ['Cem'])), slDays),
    type('Kasse', Array.from({ length: 4 }, (_, i) => mk(10 + i, 1, ['Dora'])), slDays)]) },
  english: { lang: 'en', d: data([type('Kitchen', [mk(8, 3, ['Anna']), mk(10, 2, ['Bo', 'Cem'], 'Set-up')], ['2025-07-12', '2025-07-13'])]) },
  long: { d: data([type('Küche mit sehr langem Bereichsnamen für den Test', [mk(8, 12, ['Maximilian-Alexander von Hohenzollern', 'Bo', 'Christopher', 'Wolfgang Amadeus Mozart', 'Supercalifragilisticexpialidocious_Nickname_lang', 'x'.repeat(100), 'Jörg', 'Anna', 'Çağla', 'Dan', 'Eva']), mk(10, 3, ['A'], 'y'.repeat(200)), mk(12, 3, ['A'], 'Ein langer Kommentar mit vielen Wörtern, der sicher über mehrere Zeilen laufen muss und dann abgeschnitten wird, weil er zu lang ist.')])]) },
  special: { d: data([type('Küche', [mk(8, 3, ['Anna', 'Bo']), mk(10, 4, ['Jörg', 'Çağla'], '', { is_locked: true }), mk(12, -1, ['Max', 'Moritz', 'Lena']), mk(14, -1, []), mk(16, 6, ['A', 'B', 'C', 'D', 'E', 'F'], '', { is_locked: true }), mk(18, 2, [{}].map(() => 'Z'))])]) },
  placeholder: { d: data([type('Küche', [mk(8, 0, [], 'Anlieferung Getränke'), mk(10, 3, ['Anna']), mk(12, 0, ['Bo'])])]) },
  empty: { d: data([type('Küche', [], [])]) },
  'type-normal': { opts: { grouping: 'type' }, d: data([
    type('Küche', [mk(8, 3, ['Anna', 'Jörg']), mk(10, 2, ['Bo', 'Çağla'], 'Aufbau Küche, bitte Schürze'), mk(12, 4, []), mk(14, 3, ['Çağla', 'Dan', 'Eva']), mk(16, 2, ['A', 'B'], '', { is_locked: true }), mk(18, -1, ['X'])], ['2025-07-12', '2025-07-13']),
    type('Bar', [mk(18, 2, ['Fritz'])], ['2025-07-13']),
    type('Leer', [], ['2025-07-12'])]) },
  'type-many': { opts: { grouping: 'type' }, d: data([
    type('Küche', Array.from({ length: 9 }, (_, i) => mk(8 + i, 3, i % 3 ? ['Anna', 'Bo'] : [], i % 2 ? 'Kommentar ' + i : '')), slDays),
    type('Bar', Array.from({ length: 6 }, (_, i) => mk(14 + i, 2, ['Cem'])), slDays),
    type('Kasse', Array.from({ length: 4 }, (_, i) => mk(10 + i, 1, ['Dora'])), slDays)]) },
  'type-english': { lang: 'en', opts: { grouping: 'type' }, d: data([type('Kitchen', [mk(8, 3, ['Anna']), mk(10, 2, ['Bo', 'Cem'], 'Set-up')], ['2025-07-12', '2025-07-13'])]) },
  midnight: { d: data([type('Bar', [mk(22, 3, ['Anna'], '', { duration: 180 }), mk(1, 2, ['Bo'], 'nach Mitternacht', { start_time: '2025-07-13T01:00:00' })], ['2025-07-12']), type('Küche', [mk(10, 2, ['Cem'])], ['2025-07-13'])]) },
  notitle: { d: data([{ ...type('', [mk(8, 2, ['Anna']), mk(10, 2, [])]), title_de: '', title_en: '' }, type('Bar', [mk(9, 1, ['Bo'])])]) },
  years: { d: data([type('Küche', [mk(8, 2, ['Anna'])], ['2025-12-31', '2026-01-01'])]) },
  // The second day starts near the bottom of page 1 and must carry its bar to page 2 with its first row.
  breakday: { d: data([type('Küche', Array.from({ length: 15 }, (_, i) => mk(8 + i, 3, ['Anna'])), ['2025-07-12', '2025-07-13'])]) },
};

const layouts = {
  poster: { build: buildPoster, cases },
  open: { build: buildOpenShifts, cases: openCases },
  'shift-list': { build: buildShiftList, cases: shiftListCases },
  'personal-plan': { build: buildPersonalPlan, cases: personalPlanCases },
  'person-list': { build: buildPersonList, cases: personListCases },
  matrix: { build: buildMatrix, cases: matrixCases },
  heatmap: { build: buildHeatmap, cases: heatmapCases },
  timeline: { build: buildTimeline, cases: timelineCases },
};

// Usage: node cases.mjs --list | node cases.mjs <layout> <outdir> [case ...]
// One process renders all wanted cases of a layout (loading the library is most of the time).
if (process.argv[2] === '--list') {
  console.log(Object.entries(layouts).flatMap(([l, v]) => Object.keys(v.cases).map((c) => l + '/' + c)).join(' '));
  process.exit(0);
}
const [layoutName, outDir, ...wanted] = process.argv.slice(2);
const layout = layouts[layoutName];
if (!layout) { console.error('unknown layout ' + layoutName); process.exit(1); }
for (const name of wanted.length ? wanted : Object.keys(layout.cases)) {
  const c = layout.cases[name];
  if (!c) { console.error('unknown case ' + layoutName + '/' + name); process.exit(1); }
  const lang = c.lang || 'de';
  const doc = layout.build(c.d, { lang, withQr: !!c.qr, ...(c.opts || {}) }, messages[lang], logo);
  if (doc.content.length === 0) { console.log(layoutName + '/' + name + ': no content (the modal shows the "nothing to export" error)'); continue; }
  fs.writeFileSync(`${outDir}/${name}.pdf`, await pdfMake.createPdf(doc).getBuffer());
  console.log(layoutName + '/' + name + ': ok');
}
