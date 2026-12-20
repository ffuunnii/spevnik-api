import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParts, removeSong } from './playlistParts.ts';

test('parts are validated against the song count', () => {
  assert.equal(parseParts(undefined, 2), undefined);
  assert.equal(parseParts(null, 2), null);
  assert.deepEqual(parseParts(['uvod', ''], 2), ['uvod', null]);
  assert.throws(() => parseParts(['uvod'], 2));
  assert.throws(() => parseParts(['uvod', 'nonsense'], 2));
  assert.throws(() => parseParts('uvod', 1));
});

test('removing a song keeps parts aligned', () => {
  assert.deepEqual(removeSong([1, 2, 1, 3], ['uvod', 'kyrie', 'zaver', null], 1), { song_ids: [2, 3], parts: ['kyrie', null] });
  assert.deepEqual(removeSong([1, 2], null, 2), { song_ids: [1], parts: null });
});
