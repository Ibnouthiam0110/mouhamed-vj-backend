import express from "express";
import { AppDataSource } from "../data-source";
import { asyncHandler, isUuid } from "../lib/http";
import { Album } from "../models/Album";
import { BlogPost } from "../models/BlogPost";
import { Concert } from "../models/Concert";
import { Gallery } from "../models/Gallery";
import { Song } from "../models/Song";
import { getOrCreateArtist } from "../services/artist";

const router = express.Router();

const pageParams = (query: express.Request["query"], defaultLimit: number) => {
  const page = Math.max(1, parseInt(query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit as string) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
};

// Track order set in the admin, then upload order for songs without a number.
const sortTracks = (songs: Song[] = []) =>
  songs
    .filter((song) => song.isPublished)
    .sort(
      (a, b) =>
        (a.trackNumber ?? Number.MAX_SAFE_INTEGER) - (b.trackNumber ?? Number.MAX_SAFE_INTEGER) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

const notFound = (res: express.Response, message: string) => res.status(404).json({ error: message });

const publishedSongs = () =>
  AppDataSource.getRepository(Song)
    .createQueryBuilder("song")
    .leftJoinAndSelect("song.album", "album")
    .where('song."isPublished" = true')
    .andWhere('(song."albumId" IS NULL OR album."isPublished" = true)');

// Artist endpoints
router.get(
  "/artist",
  asyncHandler(async (_req, res) => {
    const artist = await getOrCreateArtist();
    const [albums, blogPosts, concerts, gallery] = await Promise.all([
      AppDataSource.getRepository(Album).find({ where: { artistId: artist.id, isPublished: true } }),
      AppDataSource.getRepository(BlogPost).find({ where: { artistId: artist.id, published: true } }),
      AppDataSource.getRepository(Concert).find({ where: { artistId: artist.id } }),
      AppDataSource.getRepository(Gallery).find({ where: { artistId: artist.id } }),
    ]);
    res.json({ ...artist, albums, blogPosts, concerts, gallery });
  })
);

// Albums endpoints
router.get(
  "/albums",
  asyncHandler(async (_req, res) => {
    const albums = await AppDataSource.getRepository(Album).find({
      where: { isPublished: true },
      relations: ["artist", "songs"],
      order: { releaseDate: "DESC" },
    });
    res.json(albums.map((album) => ({ ...album, songs: sortTracks(album.songs) })));
  })
);

router.get(
  "/albums/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, "Album not found");
    const album = await AppDataSource.getRepository(Album).findOne({
      where: { id: req.params.id, isPublished: true },
      relations: ["artist", "songs"],
    });
    if (!album) return notFound(res, "Album not found");
    res.json({ ...album, songs: sortTracks(album.songs) });
  })
);

// Songs endpoints
router.get(
  "/songs",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query, 20);
    const [songs, total] = await publishedSongs()
      .orderBy("song.createdAt", "DESC")
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    res.json({ data: songs, total, page, limit });
  })
);

router.get(
  "/songs/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, "Song not found");
    const song = await publishedSongs().andWhere("song.id = :id", { id: req.params.id }).getOne();
    if (!song) return notFound(res, "Song not found");
    res.json(song);
  })
);

// Blog endpoints
router.get(
  "/blog",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query, 10);
    const [posts, total] = await AppDataSource.getRepository(BlogPost).findAndCount({
      where: { published: true },
      skip,
      take: limit,
      order: { publishedAt: "DESC" },
    });
    res.json({ data: posts, total, page, limit });
  })
);

router.get(
  "/blog/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, "Blog post not found");
    const post = await AppDataSource.getRepository(BlogPost).findOne({
      where: { id: req.params.id, published: true },
    });
    if (!post) return notFound(res, "Blog post not found");
    res.json(post);
  })
);

// Concerts endpoints
router.get(
  "/concerts",
  asyncHandler(async (_req, res) => {
    const concerts = await AppDataSource.getRepository(Concert).find({ order: { date: "ASC" } });
    res.json(concerts);
  })
);

router.get(
  "/concerts/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, "Concert not found");
    const concert = await AppDataSource.getRepository(Concert).findOne({ where: { id: req.params.id } });
    if (!concert) return notFound(res, "Concert not found");
    res.json(concert);
  })
);

// Gallery endpoints
router.get(
  "/gallery",
  asyncHandler(async (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category.slice(0, 60) : undefined;
    const gallery = await AppDataSource.getRepository(Gallery).find({
      where: category ? { category } : {},
      order: { createdAt: "DESC" },
    });
    res.json(gallery);
  })
);

router.get(
  "/gallery/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res, "Media not found");
    const media = await AppDataSource.getRepository(Gallery).findOne({ where: { id: req.params.id } });
    if (!media) return notFound(res, "Media not found");
    res.json(media);
  })
);

export default router;
