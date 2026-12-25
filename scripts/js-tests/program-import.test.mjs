import { readFileSync } from 'node:fs';
// Tests for internal/web/static/js/program-import.js (import of program items).
// Run from the repo root: node --test scripts/js-tests/

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseProgram, previewProgram, programRequests, PROGRAM_TARGETS } from '../../internal/web/static/js/program-import.js';

const types = [
  { id: 1, title_de: 'Bühne', title_en: 'Stage', shifts: [{ start_time: '2026-05-22T12:00:00', duration: 240 }] },
  { id: 2, title_de: 'Technik', title_en: 'Tech', shifts: [] },
  { id: 3, title_de: 'Info Desk', title_en: 'Info Desk', shifts: [] },
];
// Friday to Sunday
const ctx = { startDate: '2026-05-22', endDate: '2026-05-24', boundary: 240, multilingual: true, types, defaultTypeId: null };

const parse = (text, c = {}) => parseProgram(text, { ...ctx, ...c });
const preview = (text, existing = [], c = {}) => previewProgram(parse(text, c), existing, { ...ctx, ...c });
const brief = (text, c) => parse(text, c).entries.map((e) => `${e.data.start_time} ${e.data.duration}`);
const keys = (text, c) => parse(text, c).entries.flatMap((e) => e.errors.map((x) => x.key));
const stored = (id, title, start, extra = {}) => ({
  id, title_de: title, title_en: title, start_time: start, duration: 60,
  description_de: '', description_en: '', link_url: '', external_id: '', type_ids: [1], ...extra,
});

describe('lines', () => {
  it('reads days, times and types', () => {
    const parsed = parse('1 14:00-14:45 Keynote: Open nets @Bühne\n23.5. 15:00+90m Panel @Stage,Tech\nSun 20:00 - 02:00 DJ @InfoDesk');
    assert.equal(parsed.format, 'lines');
    assert.deepEqual(parsed.entries.map((e) => e.data), [
      { title: 'Keynote: Open nets', start_time: '2026-05-22T14:00:00', duration: 45, type_ids: [1] },
      { title: 'Panel', start_time: '2026-05-23T15:00:00', duration: 90, type_ids: [1, 2] },
      { title: 'DJ', start_time: '2026-05-24T20:00:00', duration: 360, type_ids: [3] },
    ]);
  });

  it('a day number or weekday before the boundary is the night after it, a date is the calendar date', () => {
    assert.deepEqual(brief('1 01:00-02:00 A\nFr 01:00-02:00 B\n23.5. 01:00-02:00 C'), [
      '2026-05-23T01:00:00 60', '2026-05-23T01:00:00 60', '2026-05-23T01:00:00 60',
    ]);
  });

  it('accepts a weekday together with a date and German weekdays', () => {
    assert.deepEqual(brief('Sa 23.5. 10:00-11:00 A\nSamstag 10-11 B'), ['2026-05-23T10:00:00 60', '2026-05-23T10:00:00 60']);
  });

  it('a default line sets the types until it is reset, comments are skipped', () => {
    const parsed = parse('# Stage\n[@Bühne]\n1 10-11 A\n1 11-12 B @Tech\n[]\n1 12-13 C');
    assert.deepEqual(parsed.entries.map((e) => e.data.type_ids), [[1], [2], undefined]);
  });

  it('keeps an "@" inside a title', () => {
    assert.equal(parse('1 10-11 Lunch @ Garden, a@b').entries[0].data.title, 'Lunch @ Garden, a@b');
  });

  it('reports errors per line', () => {
    assert.deepEqual(keys('Keynote at noon'), ['bad_line']);
    assert.deepEqual(keys('31.2. 10-11 A'), ['bad_day']);
    assert.deepEqual(keys('9 10-11 A'), ['outside']);
    assert.deepEqual(keys('Mo 10-11 A'), ['bad_day']);
    assert.deepEqual(keys('1 25:00-26:00 A'), ['bad_time']);
    assert.deepEqual(keys('1 10:00 A'), ['no_end']);
    assert.deepEqual(keys('1 10-11'), ['no_title']);
    assert.deepEqual(keys('1 10-11 A @Tent'), ['unknown_type']);
    assert.deepEqual(keys('[@Tent]\n1 10-11 A'), ['unknown_type']);
    assert.deepEqual(keys('Fr 10-11 A', { endDate: '2026-05-29' }), ['ambiguous_day']);
  });
});

describe('tables', () => {
  it('detects headings and reads German and ISO cells', () => {
    const parsed = parse('Tag;Beginn;Ende;Titel;Raum;ID\nSa;14:00;14:45;Keynote;Bühne;a1\n;2026-05-24T23:00;01:00;Night;Stage, Technik;a2');
    assert.equal(parsed.format, 'table');
    assert.deepEqual(parsed.mapping, ['day', 'start', 'end', 'title', 'types', 'external_id']);
    assert.deepEqual(parsed.entries.map((e) => e.data), [
      { external_id: 'a1', title: 'Keynote', start_time: '2026-05-23T14:00:00', duration: 45, type_ids: [1] },
      { external_id: 'a2', title: 'Night', start_time: '2026-05-24T23:00:00', duration: 120, type_ids: [1, 2] },
    ]);
  });

  it('takes a duration, or an end with a date', () => {
    assert.deepEqual(brief('Start\tDuration\tTitle\n22.5. 10:00\t45\tA\n22.5. 10:00\t1:30\tB'), [
      '2026-05-22T10:00:00 45', '2026-05-22T10:00:00 90',
    ]);
    assert.deepEqual(brief('Start,End,Title\n2026-05-24 22:00,2026-05-25 01:00,A'), ['2026-05-24T22:00:00 180']);
  });

  it('rejects times with an offset and broken values', () => {
    assert.deepEqual(keys('Start;End;Title\n2026-05-22T10:00:00+02:00;11:00;A'), ['bad_time']);
    assert.deepEqual(keys('Day;Start;Duration;Title\n1;10:00;soon;A'), ['bad_duration']);
    assert.deepEqual(keys('Day;Start;End;Title\n1-2;10:00;11:00;A'), ['bad_day']);
    assert.deepEqual(keys('Day;Start;End;Title;Link\n1;10:00;11:00;A;ftp://x'), ['bad_link']);
  });

  it('guesses the columns of a table without headings', () => {
    const parsed = parse('Sa;14:00;14:45;Keynote;Bühne');
    assert.equal(parsed.format, 'table');
    assert.deepEqual(parsed.mapping, ['day', 'start', 'end', 'title', 'types']);
  });

  it('asks for columns it does not know', () => {
    const parsed = parse('Wann;Was\n1 10:00;A');
    assert.deepEqual(parsed.missing, ['start', 'title']);
    assert.equal(previewProgram(parsed, [], ctx).blocked, true);
    const mapped = parseProgram('Wann;Was\n22.5. 10:00;A', ctx, ['start', 'title']);
    assert.deepEqual(mapped.missing, []);
    assert.deepEqual(mapped.entries[0].errors.map((e) => e.key), ['no_end']);
  });

  it('is empty without content', () => {
    assert.equal(parse(' \n ').format, 'empty');
    assert.equal(preview('').blocked, true);
  });
});

describe('preview', () => {
  it('sorts entries into new, changed and unchanged and fills both languages', () => {
    const existing = [stored(1, 'Keynote', '2026-05-22T10:00:00'), stored(2, 'Panel', '2026-05-22T11:00:00')];
    const result = preview('1 10-11 keynote @Bühne\n1 11:00+90m Panel\n1 13-14 Reading', existing);
    assert.deepEqual(result.rows.map((r) => r.status), ['changed', 'changed', 'new']);
    assert.deepEqual(result.rows[0].changes, ['title_de', 'title_en']);
    assert.deepEqual(result.rows[1].patch, { duration: 90 });
    assert.equal(result.rows[2].item.title_de, 'Reading');
    assert.equal(result.rows[2].item.title_en, 'Reading');
    assert.equal(preview('1 10-11 Keynote', existing).rows[0].status, 'unchanged');
  });

  it('a single title column keeps translations', () => {
    const existing = [stored(1, '', '2026-05-22T10:00:00', { title_de: 'Lesung', title_en: 'Reading' })];
    assert.equal(preview('1 10-11 Reading', existing).rows[0].status, 'unchanged');
  });

  it('compares stored descriptions despite their escaping', () => {
    const existing = [stored(1, 'A', '2026-05-22T10:00:00', { description_de: 'Tom &amp; Jerry&#39;s', description_en: 'Tom &amp; Jerry&#39;s' })];
    assert.equal(preview('Day;Start;End;Title;Description\n1;10:00;11:00;A;Tom & Jerry\'s', existing).rows[0].status, 'unchanged');
  });

  it('applies the default type to new items only', () => {
    const existing = [stored(1, 'A', '2026-05-22T10:00:00', { type_ids: [2] })];
    const result = preview('1 10-11 A\n1 11-12 B', existing, { defaultTypeId: 1 });
    assert.deepEqual(result.rows.map((r) => [r.status, r.item.type_ids]), [['unchanged', [2]], ['new', [1]]]);
  });

  it('matches by external ID first, also after renaming and moving', () => {
    const existing = [stored(1, 'Old', '2026-05-22T10:00:00', { external_id: 'x' })];
    const [row] = preview('Day;Start;End;Title;ID\n2;15:00;16:00;New;x', existing).rows;
    assert.equal(row.id, 1);
    assert.deepEqual(row.changes, ['start_time', 'title_de', 'title_en']);
  });

  it('adds the external ID to a hand-made item, but never matches another ID', () => {
    const list = 'Day;Start;End;Title;ID\n1;10:00;11:00;A;new';
    assert.deepEqual(preview(list, [stored(1, 'A', '2026-05-22T10:00:00')]).rows[0].patch, { external_id: 'new' });
    assert.equal(preview(list, [stored(1, 'A', '2026-05-22T10:00:00', { external_id: 'old' })]).rows[0].status, 'new');
  });

  it('recognises a moved item only if it is unambiguous on that day', () => {
    const one = [stored(1, 'A', '2026-05-22T10:00:00')];
    assert.equal(preview('1 12-13 A', one).rows[0].id, 1);
    assert.deepEqual(preview('1 12-13 A\n1 14-15 A', one).rows.map((r) => r.status), ['new', 'new']);
    const two = [...one, stored(2, 'A', '2026-05-22T16:00:00')];
    assert.equal(preview('1 12-13 A', two).rows[0].status, 'new');
    assert.equal(preview('2 12-13 A', one).rows[0].status, 'new');
  });

  it('allows the same title and time in two rooms and prefers the matching one', () => {
    const existing = [stored(1, 'Break', '2026-05-22T10:00:00'), stored(2, 'Break', '2026-05-22T10:00:00', { type_ids: [2] })];
    const result = preview('1 10-11 Break @Tech\n1 10-11 Break @Stage', existing);
    assert.deepEqual(result.rows.map((r) => [r.id, r.status]), [[2, 'unchanged'], [1, 'unchanged']]);
  });

  it('reports duplicates and puts error rows first', () => {
    const result = preview('1 10-11 A\n1 10-11 A\n1 12-13 B');
    assert.deepEqual(result.rows.map((r) => [r.line, r.status]), [[2, 'error'], [1, 'new'], [3, 'new']]);
    assert.equal(result.rows[0].errors[0].key, 'duplicate');
    assert.equal(result.blocked, true);
    assert.deepEqual(programRequests(result), { create: [], update: [], remove: [] });
    assert.equal(preview('Day;Start;End;Title;ID\n1;10:00;11:00;A;x\n1;12:00;13:00;B;x').rows[0].errors[0].key, 'duplicate_id');
  });

  it('counts items without a shift', () => {
    const result = preview('1 12-13 A @Stage\n1 17-18 B @Stage\n1 12-13 C');
    assert.deepEqual(result.rows.map((r) => r.noShift), [false, true, true]);
    assert.equal(result.counts.noShift, 2);
  });
});

describe('second link', () => {
  const head = 'Day;Start;End;Title;Link;Link 2;Link label 2 (German);Link label 2 (English)';
  const url = 'https://example.org';

  it('is read with its labels and checked like the first one', () => {
    const [row] = preview(`${head}\n1;10:00;11:00;A;;${url}/b;;Map`).rows;
    assert.deepEqual([row.item.link_url, row.item.link2_url, row.item.link2_label_de, row.item.link2_label_en],
      ['', `${url}/b`, 'Map', 'Map']);
    assert.deepEqual(keys(`${head}\n1;10:00;11:00;A;;ftp://x;;`), ['bad_link']);
    const result = preview(`${head}\n1;10:00;11:00;A;${url};;Folien;Slides`);
    assert.deepEqual(result.rows[0].errors.map((e) => e.key), ['label_without_link']);
  });

  it('stays without a column', () => {
    const existing = [stored(1, 'A', '2026-05-22T10:00:00', { link2_url: url, link2_label_de: '', link2_label_en: '' })];
    assert.equal(preview('1 10-11 A', existing).rows[0].status, 'unchanged');
  });
});

describe('link labels', () => {
  const head = 'Day;Start;End;Title;Link;Link label (German);Link label (English)';
  const url = 'https://example.org';
  const linked = (extra) => [stored(1, 'A', '2026-05-22T10:00:00', { link_url: url, link_label_de: '', link_label_en: '', ...extra })];

  it('reads both columns; one of them fills both languages', () => {
    const rows = preview(`${head}\n1;10:00;11:00;A;${url};Folien;Slides\n1;12:00;13:00;B;${url};;Map`).rows;
    assert.deepEqual(rows.map((r) => [r.item.link_label_de, r.item.link_label_en]), [['Folien', 'Slides'], ['Map', 'Map']]);
    const [row] = preview(`${head}\n1;10:00;11:00;A;;Folien;`, linked()).rows;
    assert.deepEqual(row.patch, { link_label_de: 'Folien', link_label_en: 'Folien' });
  });

  it('a monolingual plan keeps one label', () => {
    const [row] = preview(`${head}\n1;10:00;11:00;A;${url};Folien;`, [], { multilingual: false }).rows;
    assert.deepEqual([row.item.link_label_de, row.item.link_label_en], ['', 'Folien']);
  });

  it('compares with the stored labels and keeps them without a column', () => {
    const existing = linked({ external_id: 'x', link_label_de: 'Folien', link_label_en: 'Slides' });
    const table = (de, en) => `${head};ID\n1;10:00;11:00;A;${url};${de};${en};x`;
    assert.equal(preview(table('Folien', 'Slides'), existing).rows[0].status, 'unchanged');
    assert.equal(preview(table('', ''), existing).rows[0].status, 'unchanged');
    assert.equal(preview('1 10-11 A', existing).rows[0].status, 'unchanged');
    assert.deepEqual(preview(table('Folien', 'Deck'), existing).rows[0].patch, { link_label_en: 'Deck' });
  });

  it('rejects long labels and labels without a link', () => {
    assert.deepEqual(keys(`${head}\n1;10:00;11:00;A;${url};${'x'.repeat(61)};y`), ['link_label_long']);
    const result = preview(`${head}\n1;10:00;11:00;A;;Folien;Slides`);
    assert.deepEqual(result.rows[0].errors.map((e) => e.key), ['label_without_link']);
    assert.equal(result.blocked, true);
  });
});

describe('missing items', () => {
  const existing = [
    stored(1, 'A', '2026-05-22T10:00:00', { external_id: 'a' }),
    stored(2, 'Gone', '2026-05-22T11:00:00', { external_id: 'b' }),
    stored(3, 'By hand', '2026-05-22T12:00:00'),
  ];

  it('spares hand-made items if the list carries external IDs', () => {
    const result = preview('Day;Start;End;Title;ID\n1;10:00;11:00;A;a', existing);
    assert.deepEqual(result.missing.map((i) => i.id), [2]);
    assert.deepEqual(programRequests(result).remove, []);
    assert.deepEqual(programRequests(result, { deleteMissing: true }).remove, [{ ids: [2] }]);
  });

  it('counts every unmatched item if the list has no IDs', () => {
    assert.deepEqual(preview('1 10-11 A', existing).missing.map((i) => i.id), [2, 3]);
  });

  it('is empty while rows are in error', () => {
    assert.deepEqual(preview('1 10-11 A\nnonsense', existing).missing, []);
  });
});

describe('requests', () => {
  it('builds create and update bodies', () => {
    const existing = [stored(1, 'A', '2026-05-22T10:00:00')];
    const requests = programRequests(preview('1 10:00+30m A\n1 13-14 B @Tech', existing));
    assert.deepEqual(requests.update, [{ items: [{ id: 1, duration: 30 }] }]);
    assert.deepEqual(requests.create, [{ items: [{
      start_time: '2026-05-22T13:00:00', duration: 60, title_de: 'B', title_en: 'B',
      description_de: '', description_en: '', link_url: '', link_label_de: '', link_label_en: '',
      link2_url: '', link2_label_de: '', link2_label_en: '', type_ids: [2],
    }] }]);
  });

  it('refuses more than 500 items and splits deletions into batches', () => {
    const line = (i) => `1 10-11 Item ${i}`;
    const many = Array.from({ length: 501 }, (_, i) => line(i)).join('\n');
    assert.equal(preview(many).tooMany, true);
    assert.equal(preview(many).blocked, true);
    const existing = Array.from({ length: 501 }, (_, i) => stored(i + 1, `Old ${i}`, '2026-05-23T10:00:00'));
    const requests = programRequests(preview('1 10-11 A', existing), { deleteMissing: true });
    assert.deepEqual(requests.remove.map((r) => r.ids.length), [500, 1]);
  });
});

it('every error reason has a text and every column label is a recognised heading', () => {
  const root = new URL('../../internal/web/static/', import.meta.url);
  const reasons = [
    'bad_day', 'ambiguous_day', 'bad_time', 'bad_end', 'outside', 'bad_duration', 'no_start', 'no_day', 'no_end',
    'unknown_type', 'ambiguous_type', 'no_title', 'title_long', 'description_long', 'bad_link', 'external_id_long',
    'bad_line', 'duplicate_id', 'duplicate', 'link_label_long', 'label_without_link',
  ];
  for (const lang of ['de', 'en']) {
    const texts = JSON.parse(readFileSync(new URL(`i18n/${lang}.json`, root), 'utf8')).coord;
    for (const key of reasons) assert.ok(texts[`program_err_${key}`], `${lang} program_err_${key}`);
    for (const target of PROGRAM_TARGETS) {
      const label = texts[`program_target_${target.key}`];
      assert.ok(target.names.some(n => n.toLowerCase() === label?.toLowerCase()), `${lang} ${target.key}: ${label}`);
    }
  }
});
