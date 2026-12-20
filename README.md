# spevnik-api

Serverless API (Vercel) for [Spevník](https://spevnik.sbb.sk). Data lives in Postgres, uploaded files on FTP (both on sbb.sk).

## Endpoints

| Method | Path | Auth | Body |
|---|---|---|---|
| GET  | `/api/get` | – | all public tables in one object, plus `users` (names only) |
| GET  | `/api/get?tablename=songs` | – | one table (`categories, subcategories, songs, playlists, recordings, sheets, users`) |
| GET  | `/api/get?tablename=songs&id=5` | – | one row (404 if missing); used by the app's link previews |
| GET  | `/api/get?type=liturgy&date=2026-12-20T09:00` | – | liturgical day from [lc.kbs.sk](https://lc.kbs.sk): season, colour, psalm, acclamation, gospel – or `null`. A Saturday mass from 16:00 gets Sunday's readings. Cached a week on Vercel's CDN |
| POST | `/api/signin` | – | `{ credential }` – Google ID token → `{ token, user }` |
| POST | `/api/add?type=song\|playlist` | ✔ | JSON; a playlist may carry `parts` (see below) |
| POST | `/api/add?type=recording\|sheet` | ✔ | multipart `name, song_id, file` (max 4.5 MB) |
| POST | `/api/update?type=song\|playlist\|recording\|sheet` | ✔ | `{ id, ...fields }` |
| POST | `/api/update?type=order` | ✔ | `{ kind: 'recording'\|'sheet', song_id, ids }` |
| POST | `/api/delete?type=song\|playlist\|recording\|sheet` | ✔ | `{ id }` – deleting a song also deletes its files and removes it from playlists; a playlist is only marked deleted (`deleted_at`) and comes back with `/api/update?type=playlist { id, restore: true }` |

"Auth ✔" = header `Authorization: Bearer <token from /api/signin>`.
Only Google accounts whose email exists in the `users` table can sign in. `/api/get` shows other people
only `id, firstname, lastname` of users (for "who made this playlist"), never e-mails.

### Playlist parts

`playlists.parts` (`text[]`, nullable) labels each song with its part of the mass, aligned with
`song_ids`: `uvod, kyrie, gloria, zalm, aleluja, chvala, obetovanie, svaty, otcenas, baranok, prijimanie, zaver`
or `null`. Sending `song_ids` to `update` always replaces `parts` too (without `parts` the labels are
cleared), so the two never get out of step; deleting a song removes it from both. Schema changes are in
`migrations/`.

## Tests

```sh
npm test               # node:test via tsx: lc.kbs.sk parser (saved pages in lib/__fixtures__) and parts helpers
```

## Development

```sh
npm install
cp .env.example .env   # fill in
npm run typecheck
npm run local          # http://localhost:3000/api/... (runs api/ handlers with tsx, reloads on change)
```

`vercel dev` also works, but on Windows it needs Developer Mode (symlink rights).

All env variables are documented in `.env.example` and must also be set in the Vercel project settings.
