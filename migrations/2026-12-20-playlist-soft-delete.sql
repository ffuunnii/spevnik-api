-- Playlists are soft-deleted: /api/delete sets deleted_at, and /api/get hides those rows.
-- Restore with POST /api/update?type=playlist { id, restore: true } (or SET deleted_at = NULL).
-- Additive and nullable: existing rows stay visible.
ALTER TABLE playlists ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
