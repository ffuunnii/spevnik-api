import type { VercelRequest } from '@vercel/node';
import formidable from 'formidable';
import path from 'node:path';
import { ATTACHMENTS, isAttachmentKind, MAX_UPLOAD_BYTES, type AttachmentKind } from '../lib/attachments.js';
import { requireUser, type AuthUser } from '../lib/auth.js';
import { withClient } from '../lib/db.js';
import { removeFileByUrl, uploadFile } from '../lib/ftp.js';
import { parseParts } from '../lib/playlistParts.js';
import { body, HttpError, optionalInt, queryParam, requireInt, requireString, route } from '../lib/http.js';

/**
 * POST /api/add?type=song       JSON { name, category_id, subcategory_id?, content }
 * POST /api/add?type=playlist   JSON { name, date, song_ids?, parts? }  (parts aligned with song_ids)
 * POST /api/add?type=recording  multipart { name, song_id, file }
 * POST /api/add?type=sheet      multipart { name, song_id, file }
 */
export default route(['POST'], async (req, res) => {
  const user = await requireUser(req);
  const type = queryParam(req, 'type');

  if (isAttachmentKind(type)) return res.json(await addAttachment(req, user, type));

  const data = body(req);

  if (type === 'song') {
    if (!Array.isArray(data.content)) throw new HttpError(400, 'Field "content" must be an array');
    const row = await withClient(async (db) =>
      (
        await db.query(
          `INSERT INTO songs (name, category_id, subcategory_id, content) VALUES ($1, $2, $3, $4) RETURNING *`,
          [
            requireString(data.name, 'name'),
            requireInt(data.category_id, 'category_id'),
            optionalInt(data.subcategory_id, 'subcategory_id'),
            JSON.stringify(data.content),
          ],
        )
      ).rows[0],
    );
    return res.json(row);
  }

  if (type === 'playlist') {
    const songIds = Array.isArray(data.song_ids) ? data.song_ids.map((id) => requireInt(id, 'song_ids')) : [];
    const parts = parseParts(data.parts, songIds.length) ?? null;
    const row = await withClient(async (db) =>
      (
        await db.query(
          `INSERT INTO playlists (name, date, song_ids, parts, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [requireString(data.name, 'name'), requireString(data.date, 'date'), songIds, parts, user.id],
        )
      ).rows[0],
    );
    return res.json(row);
  }

  throw new HttpError(400, 'Invalid type');
});

async function addAttachment(req: VercelRequest, user: AuthUser, kind: AttachmentKind) {
  const { table, orderColumn, extensions } = ATTACHMENTS[kind];

  const form = formidable({ maxFiles: 1, maxFileSize: MAX_UPLOAD_BYTES });
  let fields: formidable.Fields;
  let files: formidable.Files;
  try {
    [fields, files] = await form.parse(req);
  } catch {
    throw new HttpError(413, 'File is too large (max 4.5 MB)');
  }

  const file = files.file?.[0];
  if (!file) throw new HttpError(400, 'Missing file');
  const originalName = file.originalFilename ?? 'file';
  if (!(extensions as readonly string[]).includes(path.extname(originalName).toLowerCase())) {
    throw new HttpError(400, `Allowed file types: ${extensions.join(', ')}`);
  }
  const name = requireString(fields.name?.[0], 'name');
  const songId = requireInt(fields.song_id?.[0], 'song_id');

  const url = await uploadFile(file.filepath, originalName);
  try {
    return await withClient(async (db) =>
      (
        await db.query(
          `INSERT INTO ${table} (name, pathtofile, song_id, user_id, ${orderColumn})
           VALUES ($1, $2, $3, $4, (SELECT COALESCE(MAX(${orderColumn}), 0) + 1 FROM ${table} WHERE song_id = $3))
           RETURNING *`,
          [name, url, songId, user.id],
        )
      ).rows[0],
    );
  } catch (err) {
    await removeFileByUrl(url); // don't leave an orphaned file on FTP
    throw err;
  }
}
