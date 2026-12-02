import { AppDataSource } from "../data-source";

// Position given to a song added at the end of an album.
export const nextTrackNumber = async (albumId: string) => {
  const [row] = await AppDataSource.query(
    `SELECT GREATEST(COALESCE(MAX("trackNumber"), 0), COUNT(*))::int + 1 AS next FROM songs WHERE "albumId" = $1`,
    [albumId]
  );
  return Number(row?.next) || 1;
};

// Songs added to an album before track positions existed get one, after the numbered
// tracks and in the order they were created. Albums already in order are left untouched.
export const numberAlbumTracks = async () => {
  const [, updated] = await AppDataSource.query(`
    UPDATE songs s
       SET "trackNumber" = ordered.position
      FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "albumId"
                 ORDER BY "trackNumber" ASC NULLS LAST, "createdAt" ASC
               ) AS position
          FROM songs
         WHERE "albumId" IN (SELECT "albumId" FROM songs WHERE "albumId" IS NOT NULL AND "trackNumber" IS NULL)
      ) ordered
     WHERE s.id = ordered.id
       AND s."trackNumber" IS DISTINCT FROM ordered.position
  `);
  return Number(updated) || 0;
};
