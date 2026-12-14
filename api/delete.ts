import { ATTACHMENTS, isAttachmentKind } from '../lib/attachments.js';
import { requireUser } from '../lib/auth.js';
import { withTransaction } from '../lib/db.js';
import { removeFilesByUrl } from '../lib/ftp.js';
import { body, HttpError, queryParam, requireInt, route } from '../lib/http.js';

/**
 * POST /api/delete?type=song|playlist|recording|sheet   { id }
 *
 * Deleting a song also deletes its recordings and sheets (rows and files)
 * and removes it from every playlist.
 */
export default route(['POST'], async (req, res) => {
  await requireUser(req);
  const type = queryParam(req, 'type');
  const id = requireInt(body(req).id, 'id');

  const filesToRemove = await withTransaction(async (db) => {
    if (type === 'song') {
      const files = await db.query<{ pathtofile: string }>(
        `DELETE FROM recordings WHERE song_id = $1 RETURNING pathtofile`,
        [id],
      );
      const sheets = await db.query<{ pathtofile: string }>(
        `DELETE FROM sheets WHERE song_id = $1 RETURNING pathtofile`,
        [id],
      );
      await db.query(`UPDATE playlists SET song_ids = array_remove(song_ids, $1) WHERE $1 = ANY(song_ids)`, [id]);
      const deleted = await db.query(`DELETE FROM songs WHERE id = $1`, [id]);
      if (deleted.rowCount === 0) throw new HttpError(404, 'Not found');
      return [...files.rows, ...sheets.rows].map((r) => r.pathtofile);
    }

    if (type === 'playlist') {
      const deleted = await db.query(`DELETE FROM playlists WHERE id = $1`, [id]);
      if (deleted.rowCount === 0) throw new HttpError(404, 'Not found');
      return [];
    }

    if (isAttachmentKind(type)) {
      // The file path comes from the DB, never from the request.
      const deleted = await db.query<{ pathtofile: string }>(
        `DELETE FROM ${ATTACHMENTS[type].table} WHERE id = $1 RETURNING pathtofile`,
        [id],
      );
      if (deleted.rowCount === 0) throw new HttpError(404, 'Not found');
      return deleted.rows.map((r) => r.pathtofile);
    }

    throw new HttpError(400, 'Invalid type');
  });

  await removeFilesByUrl(filesToRemove);
  return res.json({ success: true });
});
