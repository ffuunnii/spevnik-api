import { ATTACHMENTS, isAttachmentKind } from '../lib/attachments.js';
import { requireUser } from '../lib/auth.js';
import { withTransaction } from '../lib/db.js';
import { removeFilesByUrl } from '../lib/ftp.js';
import { removeSong } from '../lib/playlistParts.js';
import { body, HttpError, queryParam, requireInt, route } from '../lib/http.js';

/**
 * POST /api/delete?type=song|playlist|recording|sheet   { id }
 *
 * Deleting a song also deletes its recordings and sheets (rows and files)
 * and removes it from every playlist.
 * A playlist is only marked deleted (deleted_at), so it can be restored:
 * POST /api/update?type=playlist { id, restore: true }.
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
      // Rebuilt in JS rather than array_remove, so the mass-part labels stay aligned with the songs.
      const playlists = await db.query<{ id: number; song_ids: number[]; parts: (string | null)[] | null }>(
        `SELECT id, song_ids, parts FROM playlists WHERE $1 = ANY(song_ids) FOR UPDATE`,
        [id],
      );
      for (const p of playlists.rows) {
        const next = removeSong(p.song_ids, p.parts, id);
        await db.query(`UPDATE playlists SET song_ids = $1, parts = $2 WHERE id = $3`, [next.song_ids, next.parts, p.id]);
      }
      const deleted = await db.query(`DELETE FROM songs WHERE id = $1`, [id]);
      if (deleted.rowCount === 0) throw new HttpError(404, 'Not found');
      return [...files.rows, ...sheets.rows].map((r) => r.pathtofile);
    }

    if (type === 'playlist') {
      const deleted = await db.query(`UPDATE playlists SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`, [id]);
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
