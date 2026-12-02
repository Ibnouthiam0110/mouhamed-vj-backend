import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler, HttpError, isUuid } from "../../lib/http";
import {
  assignDefined,
  changedValues,
  optionalHttpUrl,
  optionalMedia,
  optionalText,
  parse,
  requiredDate,
  requiredText,
  z,
} from "../../lib/validation";
import { Concert } from "../../models/Concert";
import { getOrCreateArtist } from "../../services/artist";
import { isOver } from "../../services/concerts";
import { ensureMedia, releaseMedia } from "../../services/media";

const router = express.Router();
const concerts = () => AppDataSource.getRepository(Concert);

const findConcert = async (id: string) => {
  const concert = isUuid(id) ? await concerts().findOne({ where: { id } }) : null;
  if (!concert) throw new HttpError(404, "Ce concert n'existe pas ou a été supprimé.");
  return concert;
};

// A concert is "past" exactly when its date is over; before that it is upcoming,
// or "live" when the artist marks it so.
const statusFor = (date: Date, requested: Concert["status"] | undefined): Concert["status"] => {
  if (isOver(date)) return "past";
  return requested === "live" ? "live" : "upcoming";
};

const concertSchema = z.object({
  title: requiredText(200, "Donnez un nom au concert."),
  location: requiredText(200, "Indiquez le lieu du concert."),
  date: requiredDate,
  description: optionalText(5000),
  ticketUrl: optionalHttpUrl,
  image: optionalMedia,
  status: z.enum(["upcoming", "live", "past"]).optional(),
});

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(await concerts().find({ order: { date: "DESC" } }));
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json(await findConcert(req.params.id));
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = parse(concertSchema, req.body);
    await ensureMedia(input, { image: "image" });
    const artist = await getOrCreateArtist();
    const concert = concerts().create({
      title: input.title,
      location: input.location,
      date: input.date,
      description: input.description ?? undefined,
      ticketUrl: input.ticketUrl ?? undefined,
      image: input.image ?? undefined,
      status: statusFor(input.date, input.status),
      artist,
      artistId: artist.id,
    });
    const saved = await concerts().save(concert);
    res.status(201).json({ ...saved, artist: undefined });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const input = parse(concertSchema.partial(), req.body);
    const concert = await findConcert(req.params.id);
    const previousImage = concert.image;
    await ensureMedia(changedValues(input as Partial<Concert>, concert), { image: "image" });

    assignDefined(concert, input as Partial<Concert>);
    concert.status = statusFor(new Date(concert.date), input.status ?? concert.status);
    const saved = await concerts().save(concert);
    if (previousImage !== saved.image) await releaseMedia(previousImage);
    res.json(saved);
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const concert = await findConcert(req.params.id);
    await concerts().delete(concert.id);
    await releaseMedia(concert.image);
    res.status(204).end();
  })
);

export default router;
