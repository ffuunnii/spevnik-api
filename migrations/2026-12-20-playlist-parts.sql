-- Spevník 2.1: the part of the mass each playlist song is sung at ("uvod", "kyrie", … "zaver").
-- Index-aligned with song_ids; NULL for playlists without labels (all playlists made before 2.1).
-- Additive and nullable: clients that don't know the column keep working.
ALTER TABLE playlists ADD COLUMN IF NOT EXISTS parts text[];
