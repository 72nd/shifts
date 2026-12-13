// Fixed example data for layout reviews. Add a case when a new situation needs checking.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const S = process.env.STATIC;
globalThis.window = { location: { origin: 'https://shifts.example' } };
const { buildPoster } = await import('./js/export/poster.js');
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
const data = (types) => ({ exported_at: '2025-07-01T10:00:00Z', plan, shift_types: types });

const cases = {
  normal: { d: data([type('Küche', [mk(8, 3, ['Anna', 'Jörg']), mk(10, 2, ['Bo'], 'Aufbau Küche, bitte Schürze'), mk(12, 4, []), mk(14, 3, ['Çağla', 'Dan', 'Eva'])], ['2025-07-12', '2025-07-13']), type('Bar', [mk(18, 2, ['Fritz'])], ['2025-07-13'])]), qr: true },
  names: { d: data([type('Küche', [mk(8, 8, ['Maximilian-Alexander von Hohenzollern', 'Bo', 'Christopher', 'Wolfgang Amadeus Mozart', 'Supercalifragilisticexpialidocious_Nickname_ohne_Leerzeichen_lang', 'x'.repeat(100), 'Jörg', 'Anna']), mk(10, 3, ['Äöü Schmidt-Müller'])])]) },
  many: { d: data([type('Küche', [mk(8, 30, Array.from({ length: 12 }, (_, i) => 'Person' + i)), ...Array.from({ length: 16 }, (_, i) => mk(10 + i, 3, ['A' + i]))])]) },
  overflow: { d: data([type('Küche', [mk(8, 30, ['Anna']), ...Array.from({ length: 16 }, (_, i) => mk(10 + i, 3, ['A' + i]))], ['2025-07-12', '2025-07-13']), type('Bar', [mk(18, 2, ['Fritz'])], ['2025-07-13'])]), qr: true },
  unlimited: { d: data([type('Springer', [mk(8, -1, []), mk(10, -1, ['Anna', 'Bo', 'Cem']), mk(12, -1, Array.from({ length: 8 }, (_, i) => 'P' + i)), mk(14, -1, Array.from({ length: 11 }, (_, i) => 'Q' + i)), mk(16, 3, ['Eva'])])]) },
  special: { d: data([type('Küche', [mk(8, 3, ['Anna', 'Bo']), mk(10, 4, ['Jörg', 'Çağla'], '', { is_locked: true }), mk(12, -1, ['Max', 'Moritz', 'Lena']), mk(14, -1, []), mk(16, 6, ['A', 'B', 'C', 'D', 'E', 'F'], '', { is_locked: true })])]) },
  english: { d: data([type('Kitchen', [mk(8, 3, ['Anna']), mk(10, 2, [], 'Set-up')])]), lang: 'en' },
  empty: { d: data([type('Küche', [], [])]) },
};

const name = process.argv[2];
if (name === '--list') { console.log(Object.keys(cases).join(' ')); process.exit(0); }
const c = cases[name];
if (!c) { console.error('unknown case ' + name); process.exit(1); }
const lang = c.lang || 'de';
const doc = buildPoster(c.d, { lang, withQr: !!c.qr }, messages[lang], logo);
if (doc.content.length === 0) { console.log(name + ': no content (the modal shows the "nothing to export" error)'); process.exit(0); }
fs.writeFileSync(process.argv[3], await pdfMake.createPdf(doc).getBuffer());
console.log(name + ': ok');
