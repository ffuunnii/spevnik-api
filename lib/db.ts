import pg from 'pg';

// `timestamp without time zone` (OID 1114) holds wall-clock time (e.g. a playlist at 10:00).
// Return it as-is ("2025-05-04T10:00:00") instead of letting node-pg shift it into the server's timezone.
pg.types.setTypeParser(1114, (value: string) => value.replace(' ', 'T'));

export type Db = pg.Client;

function createClient(): pg.Client {
  return new pg.Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
  });
}

export async function withClient<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = createClient();
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export async function withTransaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return withClient(async (db) => {
    await db.query('BEGIN');
    try {
      const result = await fn(db);
      await db.query('COMMIT');
      return result;
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    }
  });
}
