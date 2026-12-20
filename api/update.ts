import { ATTACHMENTS, isAttachmentKind } from '../lib/attachments.js';
import { requireUser } from '../lib/auth.js';
import { withClient, withTransaction } from '../lib/db.js';
import { parseParts } from '../lib/playlistParts.js';
import { body, HttpError, optionalInt, queryParam, requireInt, requireString, route } from '../lib/http.js';

/**
 * POST /api/update?type=song       { id, name?, category_id?, subcategory_id?, content? }
 * POST /api/update?type=playlist   { id, name?, date?, song_ids?, parts? }  (song_ids without parts clears the labels)
 * POST /api/update?type=playlist   { id, restore: true }  (brings back a deleted playlist)
 * POST /api/update?type=recording  { id, name }
 * POST /api/update?type=sheet      { id, name }
 * POST /api/update?type=order      { kind: 'recording' | 'sheet', song_id, ids: [...] }  (ids in the new order)
 */
export default route(['POST'], async (req, res) => {
  await requireUser(req);
  const type = queryParam(req, 'type');
  const data = body(req);

  if (type === 'order') {
    if (!isAttachmentKind(data.kind)) throw new HttpError(400, 'Invalid kind');
    if (!Array.isArray(data.ids)) throw new HttpError(400, 'Field "ids" must be an array');
    const { table, orderColumn } = ATTACHMENTS[data.kind];
    const songId = requireInt(data.song_id, 'song_id');
    const ids = data.ids.map((id) => requireInt(id, 'ids'));
    await withTransaction(async (db) => {
      for (const [index, id] of ids.entries()) {
        await db.query(`UPDATE ${table} SET ${orderColumn} = $1 WHERE id = $2 AND song_id = $3`, [index + 1, id, songId]);
      }
    });
    return res.json({ success: true });
  }

  const id = requireInt(data.id, 'id');

  if (type === 'playlist' && data.restore === true) {
    const row = await withClient(
      async (db) =>
        (await db.query(`UPDATE playlists SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL RETURNING *`, [id]))
          .rows[0],
    );
    if (!row) throw new HttpError(404, 'Not found');
    return res.json(row);
  }

  const sets: string[] = [];
  const values: unknown[] = [];
  const set = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };

  let table: string;
  // Deleted playlists can only be restored, not edited.
  let where = '';
  if (type === 'song') {
    table = 'songs';
    if (data.name !== undefined) set('name', requireString(data.name, 'name'));
    if (data.category_id !== undefined) set('category_id', requireInt(data.category_id, 'category_id'));
    if (data.subcategory_id !== undefined) set('subcategory_id', optionalInt(data.subcategory_id, 'subcategory_id'));
    if (data.content !== undefined) {
      if (!Array.isArray(data.content)) throw new HttpError(400, 'Field "content" must be an array');
      set('content', JSON.stringify(data.content));
    }
  } else if (type === 'playlist') {
    table = 'playlists';
    where = ' AND deleted_at IS NULL';
    if (data.name !== undefined) set('name', requireString(data.name, 'name'));
    if (data.date !== undefined) set('date', requireString(data.date, 'date'));
    if (data.song_ids !== undefined) {
      if (!Array.isArray(data.song_ids)) throw new HttpError(400, 'Field "song_ids" must be an array');
      set('song_ids', data.song_ids.map((s) => requireInt(s, 'song_ids')));
      // Labels belong to positions, so new song_ids always come with their parts (or none at all).
      set('parts', parseParts(data.parts, data.song_ids.length) ?? null);
    } else if (data.parts !== undefined) {
      throw new HttpError(400, 'Field "parts" needs "song_ids"');
    }
  } else if (isAttachmentKind(type)) {
    table = ATTACHMENTS[type].table;
    set('name', requireString(data.name, 'name'));
  } else {
    throw new HttpError(400, 'Invalid type');
  }

  if (sets.length === 0) throw new HttpError(400, 'Nothing to update');
  values.push(id);
  const row = await withClient(
    async (db) =>
      (await db.query(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = $${values.length}${where} RETURNING *`, values)).rows[0],
  );
  if (!row) throw new HttpError(404, 'Not found');
  return res.json(row);
});
