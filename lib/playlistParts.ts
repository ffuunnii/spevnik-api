import { HttpError } from './http.js';

/** Mass parts a playlist song can be labelled with (`playlists.parts`, aligned with `song_ids`). */
export const MASS_PARTS = [
  'uvod',
  'kyrie',
  'gloria',
  'zalm',
  'aleluja',
  'chvala',
  'obetovanie',
  'svaty',
  'otcenas',
  'baranok',
  'prijimanie',
  'zaver',
] as const;

/**
 * Validates `parts` against the playlist's song count. `undefined` = not sent, `null` = no labels.
 * Every entry is a known part or null.
 */
export function parseParts(value: unknown, songCount: number): (string | null)[] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!Array.isArray(value)) throw new HttpError(400, 'Field "parts" must be an array');
  if (value.length !== songCount) throw new HttpError(400, 'Field "parts" must have one entry per song');
  return value.map((p) => {
    if (p === null || p === '') return null;
    if (typeof p === 'string' && (MASS_PARTS as readonly string[]).includes(p)) return p;
    throw new HttpError(400, `Unknown mass part "${String(p)}"`);
  });
}

/** Removes every occurrence of `songId`, keeping `parts` aligned. */
export function removeSong(songIds: number[], parts: (string | null)[] | null, songId: number) {
  const keep = songIds.map((id) => id !== songId);
  return {
    song_ids: songIds.filter((_, i) => keep[i]),
    parts: parts ? parts.filter((_, i) => keep[i]) : null,
  };
}
