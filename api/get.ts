import { withClient } from '../lib/db.js';
import { HttpError, queryParam, route } from '../lib/http.js';

/** Tables that may be read without signing in. `users` is deliberately not here. */
const PUBLIC_TABLES = ['categories', 'subcategories', 'songs', 'playlists', 'recordings', 'sheets'] as const;
type PublicTable = (typeof PUBLIC_TABLES)[number];

const isPublicTable = (name: string): name is PublicTable =>
  (PUBLIC_TABLES as readonly string[]).includes(name);

/**
 * GET /api/get                      -> { categories: [...], songs: [...], ... } (everything in one request)
 * GET /api/get?tablename=songs      -> [...]
 */
export default route(['GET'], async (req, res) => {
  const tablename = queryParam(req, 'tablename');
  res.setHeader('Cache-Control', 'no-store');

  if (tablename === undefined) {
    const data = await withClient(async (db) => {
      const result: Record<string, unknown[]> = {};
      for (const table of PUBLIC_TABLES) {
        result[table] = (await db.query(`SELECT * FROM ${table} ORDER BY id`)).rows;
      }
      return result;
    });
    return res.json(data);
  }

  if (!isPublicTable(tablename)) throw new HttpError(400, 'Invalid tablename');
  const rows = await withClient(async (db) => (await db.query(`SELECT * FROM ${tablename} ORDER BY id`)).rows);
  return res.json(rows);
});
