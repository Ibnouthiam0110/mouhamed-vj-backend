import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler, HttpError, isUuid } from "../../lib/http";
import {
  assignDefined,
  changedValues,
  optionalDate,
  optionalMedia,
  optionalText,
  optionalYoutubeUrl,
  parse,
  requiredText,
  uuidField,
  z,
} from "../../lib/validation";
import { Album } from "../../models/Album";
import { Song } from "../../models/Song";
import { ensureMedia, releaseMedia } from "../../services/media";
import { nextTrackNumber } from "../../services/tracks";

const router = express.Router();
const songs = () => AppDataSource.getRepository(Song);

const withAlbum = () =>
  songs()
    .createQueryBuilder("song")
    .leftJoin("song.album", "album")
    .addSelect(["album.id", "album.title", "album.coverImage", "album.isPublished"]);

const findSong = async (id: string) => {
  const song = isUuid(id) ? await withAlbum().where("song.id = :id", { id }).getOne() : null;
  if (!song) throw new HttpError(404, "Ce titre n'existe pas ou a été supprimé.");
  return song;
};

const ensureAlbum = async (albumId: string) => {
  const exists = await AppDataSource.getRepository(Album).existsBy({ id: albumId });
  if (!exists) throw new HttpError(400, "L'album choisi n'existe plus.", { albumId: "Album introuvable." });
};

const SONG_MEDIA = { audioUrl: "audio", coverImage: "image" } as const;

const songSchema = z.object({
  title: requiredText(200, "Le titre du morceau est obligatoire."),
  albumId: z
    .union([uuidField("Album invalide."), z.literal(""), z.null()])
    .optional()
    .transform((value) => (value === "" ? null : value)),
  audioUrl: optionalMedia,
  coverImage: optionalMedia,
  youtubeUrl: optionalYoutubeUrl,
  lyrics: optionalText(20000),
  duration: z.number().int().min(0).max(36000).nullish(),
  releaseDate: optionalDate,
  isPublished: z.boolean().optional(),
});

const listQuery = z.object({
  album: z.union([uuidField(), z.literal("singles")]).optional(),
  status: z.enum(["published", "draft"]).optional(),
  q: z.string().trim().max(100).optional(),
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { album, status, q } = parse(listQuery, req.query);
    const query = withAlbum().orderBy("song.createdAt", "DESC");

    if (album === "singles") query.andWhere('song."albumId" IS NULL');
    else if (album) query.andWhere('song."albumId" = :album', { album });
    if (status) query.andWhere('song."isPublished" = :published', { published: status === "published" });
    if (q) query.andWhere("song.title ILIKE :q", { q: `%${q.replace(/[\\%_]/g, "\\$&")}%` });

    res.json(await query.getMany());
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json(await findSong(req.params.id));
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = parse(songSchema, req.body);
    if (input.albumId) await ensureAlbum(input.albumId);
    await ensureMedia(input, SONG_MEDIA);

    const song = songs().create({
      title: input.title,
      albumId: input.albumId ?? undefined,
      audioUrl: input.audioUrl ?? undefined,
      coverImage: input.coverImage ?? null,
      youtubeUrl: input.youtubeUrl ?? undefined,
      lyrics: input.lyrics ?? undefined,
      duration: input.duration ?? undefined,
      releaseDate: input.releaseDate ?? undefined,
      isPublished: input.isPublished ?? true,
      trackNumber: input.albumId ? await nextTrackNumber(input.albumId) : null,
      streams: 0,
    });
    const saved = await songs().save(song);
    res.status(201).json(await findSong(saved.id));
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const input = parse(songSchema.partial(), req.body);
    const song = await findSong(req.params.id);
    const previous = { audioUrl: song.audioUrl, coverImage: song.coverImage };
    await ensureMedia(changedValues(input as Partial<Song>, song), SONG_MEDIA);

    if (input.albumId !== undefined && input.albumId !== (song.albumId ?? null)) {
      if (input.albumId) await ensureAlbum(input.albumId);
      song.trackNumber = input.albumId ? await nextTrackNumber(input.albumId) : null;
    }
    const { albumId, ...rest } = input;
    assignDefined(song, rest as Partial<Song>);
    if (albumId !== undefined) {
      // Assigning through the relation keeps TypeORM from restoring the previous album.
      song.album = (albumId ? ({ id: albumId } as Album) : null) as Album;
      song.albumId = albumId ?? (null as unknown as string);
    }

    const saved = await songs().save(song);
    await releaseMedia(
      previous.audioUrl !== saved.audioUrl ? previous.audioUrl : null,
      previous.coverImage !== saved.coverImage ? previous.coverImage : null
    );
    res.json(await findSong(saved.id));
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const song = await findSong(req.params.id);
    await songs().delete(song.id);
    await releaseMedia(song.audioUrl, song.coverImage);
    res.status(204).end();
  })
);

export default router;
