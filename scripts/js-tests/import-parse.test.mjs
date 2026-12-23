import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeText, parseTable, splitHeader, guessMapping, convertRows, changesPerson,
} from '../../internal/web/static/js/coordinate/import-parse.js';

const fields = [
  { id: 1, kind: 'choice', options: [{ id: 'a', de: 'Neu', en: 'New' }, { id: 'b', de: 'Profi', en: 'Pro' }] },
  { id: 2, kind: 'boolean', options: [] },
  { id: 3, kind: 'number', options: [] },
];
const targets = [
  { key: 'name', kind: 'name', names: ['Name', 'Spitzname'] },
  { key: 'f1', kind: 'choice', field: fields[0], names: ['Erfahrung', 'Experience'] },
  { key: 'f2', kind: 'boolean', field: fields[1], names: ['Einweisung'] },
  { key: 'f3', kind: 'number', field: fields[2], names: ['Größe'] },
  { key: 'target', kind: 'hours', names: ['Soll-Stunden'] },
  { key: 'from', kind: 'from', names: ['Anwesend ab'] },
  { key: 'until', kind: 'until', names: ['Anwesend bis'] },
];

test('decodes UTF-8 with BOM and falls back to Windows-1252', () => {
  assert.equal(decodeText(new TextEncoder().encode('\ufeffJörg')), 'Jörg');
  assert.equal(decodeText(new Uint8Array([0x4a, 0xf6, 0x72, 0x67])), 'Jörg');
});

test('parses quotes, delimiters and line numbers', () => {
  const rows = parseTable('Name;Info\r\n\r\n"A;B";"say ""hi""\nagain"\nC;');
  assert.deepEqual(rows.map((r) => r.cells), [['Name', 'Info'], ['A;B', 'say "hi"\nagain'], ['C', '']]);
  assert.deepEqual(rows.map((r) => r.line), [1, 3, 5]);
  assert.deepEqual(parseTable('a\tb,c').map((r) => r.cells), [['a', 'b,c']]);
});

test('a single column without a known header is a list of names', () => {
  const list = splitHeader(parseTable('Ada\nBo'), targets);
  assert.equal(list.header, null);
  assert.equal(list.rows.length, 2);
  assert.deepEqual(guessMapping(list, targets), ['name']);
  const table = splitHeader(parseTable('spitzname;experience;T-Shirt\nAda;Pro;M'), targets);
  assert.equal(table.rows.length, 1);
  assert.deepEqual(guessMapping(table, targets), ['name', 'f1', '']);
});

test('converts values and leaves empty cells out', () => {
  const rows = parseTable('Ada;profi;nein;1,5;7,5;23.05.2026;2026-05-24 18:00\nBo;;;;;;');
  const { people, errors } = convertRows(rows, ['name', 'f1', 'f2', 'f3', 'target', 'from', 'until'], targets);
  assert.deepEqual(errors, []);
  assert.deepEqual(people[0].data, {
    name: 'Ada', values: { 1: 'b', 2: null, 3: 1.5 }, target_minutes: 450,
    available_from: '2026-05-23T00:00:00', available_until: '2026-05-24T18:00:00',
  });
  assert.deepEqual(people[1].data, { name: 'Bo' });
});

test('reports bad values, missing, long and duplicate names', () => {
  const rows = parseTable(`Ada;Proffi\n;Neu\n${'x'.repeat(21)};Neu\nada;Neu\nCy;;;;;31.02.2026`);
  const { errors } = convertRows(rows, ['name', 'f1', '', '', '', 'from'], targets);
  assert.deepEqual(errors.map((e) => [e.line, e.type]),
    [[1, 'value'], [2, 'no_name'], [3, 'name_long'], [4, 'duplicate'], [5, 'value']]);
});

test('tells whether an import would change a stored person', () => {
  const row = { values: { 1: 'b' }, target_minutes: 450, available_from: '2026-05-23T00:00:00' };
  assert.equal(changesPerson({ name: 'Ada', values: { 1: 'b', 2: null }, target_minutes: 450 }, row), false);
  assert.equal(changesPerson({ name: 'Ada', values: { 1: 'a' } }, row), true);
  assert.equal(changesPerson({ name: 'Ada' }, null), false);
});
