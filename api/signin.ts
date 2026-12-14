import { signSession, verifyGoogleCredential } from '../lib/auth.js';
import { withClient } from '../lib/db.js';
import { body, HttpError, requireString, route } from '../lib/http.js';

/**
 * POST /api/signin   { credential }   (the ID token from "Sign in with Google")
 *
 * Only Google accounts whose email is in the `users` table may sign in.
 * Returns { token, user: { id, name, email, picture } }.
 */
export default route(['POST'], async (req, res) => {
  const google = await verifyGoogleCredential(requireString(body(req).credential, 'credential'));

  const row = await withClient(
    async (db) =>
      (
        await db.query<{ id: number; firstname: string; lastname: string; email: string }>(
          `SELECT id, firstname, lastname, email FROM users WHERE lower(email) = lower($1)`,
          [google.email],
        )
      ).rows[0],
  );
  if (!row) throw new HttpError(403, 'This account is not allowed to edit the songbook');

  const user = {
    id: row.id,
    email: row.email,
    name: `${row.firstname} ${row.lastname}`.trim() || google.name || row.email,
  };
  const token = await signSession(user);
  return res.json({ token, user: { ...user, picture: google.picture ?? null } });
});
