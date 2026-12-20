import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseLiturgy, readingsDate } from './liturgy.ts';

const parse = (compact: string) => {
  const html = readFileSync(new URL(`./__fixtures__/liturgy/${compact}.html`, import.meta.url), 'utf8');
  const date = `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
  const day = parseLiturgy(html, date);
  assert.ok(day, `parsed ${compact}`);
  return day;
};

test('4th Sunday of Advent', () => {
  const d = parse('20261220');
  assert.equal(d.dayName, '4. adventná nedeľa');
  assert.equal(d.seasonKey, 'advent');
  assert.equal(d.season, 'Adventné obdobie');
  assert.equal(d.color, 'violet');
  assert.equal(d.colorName, 'Fialová');
  assert.deepEqual(d.psalm, { ref: 'Ž 89, 2-3. 4-5. 27+29', number: 89, refrain: 'Tvoje milosrdenstvo, Pane, ospevovať budem naveky.' });
  assert.deepEqual(d.acclamation, { intro: 'Aleluja, aleluja, aleluja.', verse: 'Hľa, služobnica Pána, nech sa mi stane podľa tvojho slova.' });
  assert.equal(d.gospel, 'Lk 1, 26-38');
  assert.equal(d.url, 'https://lc.kbs.sk/?den=20261220');
});

test('Gaudete is rose and its psalm is a canticle', () => {
  const d = parse('20261213');
  assert.equal(d.color, 'rose');
  assert.equal(d.dayName, '3. adventná nedeľa (Nedeľa Gaudete)');
  assert.equal(d.psalm?.number, null);
});

test('Christmas Day is Christmas time, white, a solemnity', () => {
  const d = parse('20261225');
  assert.equal(d.dayName, 'Narodenie Pána');
  assert.equal(d.rank, 'slávnosť');
  assert.equal(d.seasonKey, 'christmas');
  assert.equal(d.color, 'white');
  assert.equal(d.psalm?.number, 96);
});

test('St Stephen is red', () => {
  const d = parse('20261226');
  assert.equal(d.color, 'red');
  assert.equal(d.seasonKey, 'christmas');
});

test('Ordinary Sunday is green', () => {
  const d = parse('20270117');
  assert.equal(d.color, 'green');
  assert.equal(d.seasonKey, 'ordinary');
});

test('Lent uses the Lent acclamation', () => {
  const d = parse('20270221');
  assert.equal(d.seasonKey, 'lent');
  assert.equal(d.color, 'violet');
  assert.equal(d.acclamation?.intro, 'Sláva ti a chvála, Ježišu Kriste.');
  assert.ok(d.acclamation?.verse);
  assert.equal(parse('20270307').color, 'rose');
});

test('Easter time is white', () => {
  const d = parse('20270404');
  assert.equal(d.seasonKey, 'easter');
  assert.equal(d.dayName, '2. Veľkonočná nedeľa alebo Nedeľa Božieho milosrdenstva');
  assert.equal(d.color, 'white');
});

test('a weekday with optional memorials takes the first option', () => {
  const d = parse('20270120');
  assert.equal(d.dayName, 'Streda 2. týždňa v Cezročnom období');
  assert.equal(d.color, 'green');
  assert.equal(d.psalm?.number, 110);
  assert.equal(d.gospel, 'Mk 3, 1-6');
});

test('garbage is null', () => {
  assert.equal(parseLiturgy('<html>nothing</html>', '2026-12-20'), null);
});

test('Saturday evening masses use the Sunday readings', () => {
  assert.equal(readingsDate('2026-12-19T18:00:00'), '2026-12-20');
  assert.equal(readingsDate('2026-12-19T09:00:00'), '2026-12-19');
  assert.equal(readingsDate('2026-12-20T09:00:00'), '2026-12-20');
  assert.equal(readingsDate('2026-12-31T19:00'), '2026-12-31');
});
