# spevnik-api

Serverless API (Vercel) for [Spevník](https://spevnik.sbb.sk). Data lives in Postgres, uploaded files on FTP (both on sbb.sk).

## Endpoints

| Method | Path | Auth | Body |
|---|---|---|---|
| GET  | `/api/get` | – | all public tables in one object |
| GET  | `/api/get?tablename=songs` | – | one table (`categories, subcategories, songs, playlists, recordings, sheets`) |
| POST | `/api/signin` | – | `{ credential }` – Google ID token → `{ token, user }` |
| POST | `/api/add?type=song\|playlist` | ✔ | JSON |
| POST | `/api/add?type=recording\|sheet` | ✔ | multipart `name, song_id, file` (max 4.5 MB) |
| POST | `/api/update?type=song\|playlist\|recording\|sheet` | ✔ | `{ id, ...fields }` |
| POST | `/api/update?type=order` | ✔ | `{ kind: 'recording'\|'sheet', song_id, ids }` |
| POST | `/api/delete?type=song\|playlist\|recording\|sheet` | ✔ | `{ id }` – deleting a song also deletes its files and removes it from playlists |

"Auth ✔" = header `Authorization: Bearer <token from /api/signin>`.
Only Google accounts whose email exists in the `users` table can sign in.

## Development

```sh
npm install
cp .env.example .env   # fill in
npm run typecheck
npm run local          # http://localhost:3000/api/... (runs api/ handlers with tsx, reloads on change)
```

`vercel dev` also works, but on Windows it needs Developer Mode (symlink rights).

All env variables are documented in `.env.example` and must also be set in the Vercel project settings.
