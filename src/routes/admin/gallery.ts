import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler, HttpError, isUuid } from "../../lib/http";
import { normalizeYoutubeUrl } from "../../lib/youtube";
import { assignDefined, changedValues, optionalText, parse, requiredMedia, requiredText, z } from "../../lib/validation";
import { Gallery } from "../../models/Gallery";
import { getOrCreateArtist } from "../../services/artist";
import { ensureMedia, releaseMedia } from "../../services/media";

const router = express.Router();
const gallery = () => AppDataSource.getRepository(Gallery);

const findItem = async (id: string) => {
  const item = isUuid(id) ? await gallery().findOne({ where: { id } }) : null;
  if (!item) throw new HttpError(404, "Cet élément n'existe pas ou a été supprimé.");
  return item;
};

const requiredYoutubeUrl = z
  .string({ error: "Collez le lien de la vidéo YouTube." })
  .trim()
  .min(1, "Collez le lien de la vidéo YouTube.")
  .max(500)
  .transform((value, ctx) => {
    const normalized = normalizeYoutubeUrl(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "Ce lien YouTube n'est pas reconnu." });
      return z.NEVER;
    }
    return normalized;
  });

const common = {
  title: requiredText(200, "Donnez un titre."),
  category: optionalText(60),
  description: optionalText(2000),
};

const photoSchema = z.object({ type: z.literal("photo"), url: requiredMedia, ...common });
const videoSchema = z.object({
  type: z.literal("video"),
  url: requiredYoutubeUrl,
  startTime: z.number().int().min(0).max(86400).nullish(),
  ...common,
});

// The type of an item cannot change once created.
const updateSchemas = {
  photo: photoSchema.omit({ type: true }).partial(),
  video: videoSchema.omit({ type: true }).partial(),
};

const listQuery = z.object({ type: z.enum(["photo", "video"]).optional() });

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { type } = parse(listQuery, req.query);
    res.json(await gallery().find({ where: type ? { type } : {}, order: { createdAt: "DESC" } }));
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = parse(z.discriminatedUnion("type", [photoSchema, videoSchema]), req.body);
    if (input.type === "photo") await ensureMedia(input, { url: "image" });
    const artist = await getOrCreateArtist();
    const item = gallery().create({
      type: input.type,
      title: input.title,
      url: input.url,
      category: input.category ?? undefined,
      description: input.description ?? undefined,
      startTime: input.type === "video" ? input.startTime ?? undefined : undefined,
      artist,
      artistId: artist.id,
    });
    const saved = await gallery().save(item);
    res.status(201).json({ ...saved, artist: undefined });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const item = await findItem(req.params.id);
    const input = parse(updateSchemas[item.type], req.body);
    const previousUrl = item.url;
    if (item.type === "photo") await ensureMedia(changedValues(input as Partial<Gallery>, item), { url: "image" });

    assignDefined(item, input as Partial<Gallery>);
    if ("startTime" in input && input.startTime === null) item.startTime = null as unknown as number;
    const saved = await gallery().save(item);
    if (saved.type === "photo" && previousUrl !== saved.url) await releaseMedia(previousUrl);
    res.json(saved);
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const item = await findItem(req.params.id);
    await gallery().delete(item.id);
    if (item.type === "photo") await releaseMedia(item.url);
    res.status(204).end();
  })
);

export default router;
