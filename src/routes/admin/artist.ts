import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler } from "../../lib/http";
import { optionalHttpUrl, optionalMedia, optionalText, parse, z } from "../../lib/validation";
import { Artist } from "../../models/Artist";
import { getOrCreateArtist } from "../../services/artist";
import { ensureMedia, releaseMedia } from "../../services/media";

const router = express.Router();

const serialize = (artist: Artist) => ({
  id: artist.id,
  name: artist.name,
  bio: artist.bio ?? "",
  bioTranslations: { en: artist.bioTranslations?.en ?? "", wo: artist.bioTranslations?.wo ?? "" },
  profileImage: artist.profileImage || null,
  socialLinks: artist.socialLinks ?? {},
  updatedAt: artist.updatedAt,
});

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(serialize(await getOrCreateArtist()));
  })
);

const SOCIAL_NETWORKS = ["instagram", "facebook", "youtube", "tiktok", "snapchat", "spotify", "twitter"] as const;

const artistSchema = z.object({
  bio: optionalText(20000),
  bioTranslations: z.object({ en: optionalText(20000), wo: optionalText(20000) }).optional(),
  profileImage: optionalMedia,
  socialLinks: z.object(Object.fromEntries(SOCIAL_NETWORKS.map((network) => [network, optionalHttpUrl]))).optional(),
});

router.patch(
  "/",
  asyncHandler(async (req, res) => {
    const input = parse(artistSchema, req.body);
    const artist = await getOrCreateArtist();
    const previousImage = artist.profileImage;

    if (input.profileImage && input.profileImage !== artist.profileImage) {
      await ensureMedia(input, { profileImage: "image" });
    }

    if (input.bio !== undefined) artist.bio = input.bio ?? "";
    if (input.bioTranslations) {
      // A translation that was not sent keeps its current text.
      const translations = { ...(artist.bioTranslations ?? {}) };
      for (const language of ["en", "wo"] as const) {
        const value = input.bioTranslations[language];
        if (value !== undefined) translations[language] = value ?? undefined;
      }
      artist.bioTranslations = translations;
    }
    if (input.profileImage !== undefined) artist.profileImage = input.profileImage ?? "";
    if (input.socialLinks) {
      const links: Record<string, string> = { ...(artist.socialLinks ?? {}) };
      for (const network of SOCIAL_NETWORKS) {
        const value = input.socialLinks[network];
        if (value !== undefined) links[network] = value ?? "";
      }
      artist.socialLinks = links;
    }

    const saved = await AppDataSource.getRepository(Artist).save(artist);
    if (previousImage !== saved.profileImage) await releaseMedia(previousImage);
    res.json(serialize(saved));
  })
);

export default router;
