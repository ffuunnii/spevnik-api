import { withClient } from '../lib/db.js';
import { HttpError, queryParam, requireInt, route } from '../lib/http.js';
import { fetchLiturgy, readingsDate } from '../lib/liturgy.js';

/** Tables that may be read without signing in. `users` is deliberately not here. */
const PUBLIC_TABLES = ['categories', 'subcategories', 'songs', 'playlists', 'recordings', 'sheets'] as const;
type PublicTable = (typeof PUBLIC_TABLES)[number];

const isPublicTable = (name: string): name is PublicTable =>
  (PUBLIC_TABLES as readonly string[]).includes(name);

/** Names only: e-mails stay private. Shown as "Pripravil(a)" on playlists. */
const USERS_QUERY = `SELECT id, firstname, lastname FROM users ORDER BY id`;

/** Deleted playlists stay in the table (deleted_at set) so they can be restored, but are never listed. */
const liveOnly = (table: string) => (table === 'playlists' ? ' AND deleted_at IS NULL' : '');

/**
 * GET /api/get                              -> { categories: [...], songs: [...], users: [...], ... } (everything at once)
 * GET /api/get?tablename=songs              -> [...]
 * GET /api/get?tablename=songs&id=5         -> {...} (one row, 404 if missing)
 * GET /api/get?type=liturgy&date=2026-12-20T09:00  -> liturgical day from lc.kbs.sk, or null
 */
export default route(['GET'], async (req, res) => {
  if (queryParam(req, 'type') === 'liturgy') {
    const date = queryParam(req, 'date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(date)) throw new HttpError(400, 'Invalid date');
    const day = await fetchLiturgy(readingsDate(date)).catch(() => null);
    // The calendar for a day doesn't change: let Vercel's CDN keep it (a failed fetch only briefly).
    res.setHeader('Cache-Control', day ? 'public, s-maxage=604800, max-age=86400' : 'public, s-maxage=300');
    return res.json(day);
  }

  const tablename = queryParam(req, 'tablename');
  res.setHeader('Cache-Control', 'no-store');

  if (tablename === undefined) {
    const data = await withClient(async (db) => {
      const result: Record<string, unknown[]> = {};
      for (const table of PUBLIC_TABLES) {
        result[table] = (await db.query(`SELECT * FROM ${table} WHERE true${liveOnly(table)} ORDER BY id`)).rows;
      }
      result.users = (await db.query(USERS_QUERY)).rows;
      return result;
    });
    return res.json(data);
  }

  if (tablename === 'users') return res.json(await withClient(async (db) => (await db.query(USERS_QUERY)).rows));
  if (!isPublicTable(tablename)) throw new HttpError(400, 'Invalid tablename');

  const idParam = queryParam(req, 'id');
  if (idParam !== undefined) {
    const id = requireInt(idParam, 'id');
    const row = await withClient(async (db) => (await db.query(`SELECT * FROM ${tablename} WHERE id = $1${liveOnly(tablename)}`, [id])).rows[0]);
    if (!row) throw new HttpError(404, 'Not found');
    return res.json(row);
  }

  const rows = await withClient(
    async (db) => (await db.query(`SELECT * FROM ${tablename} WHERE true${liveOnly(tablename)} ORDER BY id`)).rows,
  );
  return res.json(rows);
});
