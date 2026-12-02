import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler } from "../../lib/http";

const router = express.Router();

const count = async (sql: string) => {
  const rows = await AppDataSource.query(sql);
  return Number(rows[0]?.count ?? 0);
};

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const [
      albums,
      draftAlbums,
      songs,
      visibleSongs,
      songsWithAudio,
      photos,
      videos,
      upcomingConcerts,
      posts,
      draftPosts,
    ] = await Promise.all([
      count(`SELECT COUNT(*) FROM albums`),
      count(`SELECT COUNT(*) FROM albums WHERE "isPublished" = false`),
      count(`SELECT COUNT(*) FROM songs`),
      // A song is visible when it is published and is a single or belongs to a published album.
      count(
        `SELECT COUNT(*) FROM songs s LEFT JOIN albums a ON a.id = s."albumId"
          WHERE s."isPublished" = true AND (s."albumId" IS NULL OR a."isPublished" = true)`
      ),
      count(`SELECT COUNT(*) FROM songs WHERE "audioUrl" IS NOT NULL AND "audioUrl" <> ''`),
      count(`SELECT COUNT(*) FROM gallery WHERE type = 'photo'`),
      count(`SELECT COUNT(*) FROM gallery WHERE type = 'video'`),
      count(`SELECT COUNT(*) FROM concerts WHERE date >= NOW() AND status <> 'past'`),
      count(`SELECT COUNT(*) FROM blog_posts`),
      count(`SELECT COUNT(*) FROM blog_posts WHERE published = false`),
    ]);

    const [storage] = await AppDataSource.query(
      `SELECT COALESCE(SUM(size), 0)::bigint AS bytes, COUNT(*)::int AS files FROM media_files`
    );

    const recentSongs = await AppDataSource.query(
      `SELECT s.id, s.title, s."isPublished", s."updatedAt", a.title AS "albumTitle"
         FROM songs s LEFT JOIN albums a ON a.id = s."albumId"
        ORDER BY s."updatedAt" DESC LIMIT 5`
    );
    const nextConcert = await AppDataSource.query(
      `SELECT id, title, location, date FROM concerts
        WHERE date >= NOW() AND status <> 'past' ORDER BY date ASC LIMIT 1`
    );

    res.json({
      counts: { albums, draftAlbums, songs, visibleSongs, songsWithAudio, photos, videos, upcomingConcerts, posts, draftPosts },
      storage: { bytes: Number(storage.bytes), files: storage.files },
      recentSongs,
      nextConcert: nextConcert[0] ?? null,
    });
  })
);

export default router;
