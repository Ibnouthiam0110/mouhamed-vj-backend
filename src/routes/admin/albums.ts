import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler, HttpError, isUuid } from "../../lib/http";
import {
  assignDefined,
  changedValues,
  optionalDate,
  optionalMedia,
  optionalText,
  parse,
  requiredText,
  uuidField,
  z,
} from "../../lib/validation";
import { Album } from "../../models/Album";
import { Song } from "../../models/Song";
import { getOrCreateArtist } from "../../services/artist";
import { ensureMedia, releaseMedia } from "../../services/media";

const router = express.Router();
const albums = () => AppDataSource.getRepository(Album);
const songs = () => AppDataSource.getRepository(Song);

const findAlbum = async (id: string) => {
  const album = isUuid(id) ? await albums().findOne({ where: { id } }) : null;
  if (!album) throw new HttpError(404, "Cet album n'existe pas ou a été supprimé.");
  return album;
};

const tracksOf = (albumId: string) =>
  songs().find({
    where: { albumId },
    order: { trackNumber: { direction: "ASC", nulls: "LAST" }, createdAt: "ASC" },
  });

const ALBUM_MEDIA = { coverImage: "image" } as const;

const albumSchema = z.object({
  title: requiredText(200, "Le titre de l'album est obligatoire."),
  description: optionalText(5000),
  releaseDate: optionalDate,
  coverImage: optionalMedia,
  isPublished: z.boolean().optional(),
});

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const list = await albums()
      .createQueryBuilder("album")
      .loadRelationCountAndMap("album.songCount", "album.songs")
      .orderBy("album.releaseDate", "DESC", "NULLS LAST")
      .addOrderBy("album.createdAt", "DESC")
      .getMany();
    res.json(list);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const album = await findAlbum(req.params.id);
    res.json({ ...album, songs: await tracksOf(album.id) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = parse(albumSchema, req.body);
    await ensureMedia(input, ALBUM_MEDIA);
    const artist = await getOrCreateArtist();
    const album = albums().create({
      title: input.title,
      description: input.description ?? undefined,
      releaseDate: input.releaseDate ?? undefined,
      coverImage: input.coverImage ?? undefined,
      isPublished: input.isPublished ?? true,
      artist,
      artistId: artist.id,
    });
    const saved = await albums().save(album);
    res.status(201).json({ ...saved, artist: undefined, songs: [] });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const input = parse(albumSchema.partial(), req.body);
    const album = await findAlbum(req.params.id);
    const previousCover = album.coverImage;
    await ensureMedia(changedValues(input as Partial<Album>, album), ALBUM_MEDIA);

    assignDefined(album, input as Partial<Album>);
    const saved = await albums().save(album);
    if (previousCover !== saved.coverImage) await releaseMedia(previousCover);

    res.json({ ...saved, songs: await tracksOf(saved.id) });
  })
);

const tracksSchema = z.object({
  songIds: z.array(uuidField()).max(500),
});

router.put(
  "/:id/tracks",
  asyncHandler(async (req, res) => {
    const { songIds } = parse(tracksSchema, req.body);
    const album = await findAlbum(req.params.id);
    const current = await tracksOf(album.id);

    const expected = new Set(current.map((song) => song.id));
    const received = new Set(songIds.map((id) => id.toLowerCase()));
    if (
      received.size !== songIds.length ||
      received.size !== expected.size ||
      ![...received].every((id) => expected.has(id))
    ) {
      throw new HttpError(409, "La liste des titres a changé entre-temps. Rechargez la page puis réessayez.");
    }

    await AppDataSource.transaction(async (manager) => {
      for (const [index, id] of [...received].entries()) {
        await manager.update(Song, { id, albumId: album.id }, { trackNumber: index + 1 });
      }
    });
    res.json(await tracksOf(album.id));
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const album = await findAlbum(req.params.id);
    const withSongs = req.query.withSongs === "true";
    const tracks = await tracksOf(album.id);

    await AppDataSource.transaction(async (manager) => {
      if (withSongs) {
        await manager.delete(Song, { albumId: album.id });
      } else {
        // Keep the songs: they become singles.
        await manager
          .createQueryBuilder()
          .update(Song)
          .set({ albumId: () => "NULL", trackNumber: () => "NULL" })
          .where('"albumId" = :albumId', { albumId: album.id })
          .execute();
      }
      await manager.delete(Album, album.id);
    });

    await releaseMedia(
      album.coverImage,
      ...(withSongs ? tracks.flatMap((song) => [song.audioUrl, song.coverImage]) : [])
    );
    res.status(204).end();
  })
);

export default router;
