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
  z,
} from "../../lib/validation";
import { BlogPost } from "../../models/BlogPost";
import { getOrCreateArtist } from "../../services/artist";
import { ensureMedia, releaseMedia } from "../../services/media";

const router = express.Router();
const posts = () => AppDataSource.getRepository(BlogPost);

const findPost = async (id: string) => {
  const post = isUuid(id) ? await posts().findOne({ where: { id } }) : null;
  if (!post) throw new HttpError(404, "Cet article n'existe pas ou a été supprimé.");
  return post;
};

const postSchema = z.object({
  title: requiredText(200, "Le titre de l'article est obligatoire."),
  content: requiredText(100000, "Écrivez le contenu de l'article."),
  excerpt: optionalText(1000),
  featuredImage: optionalMedia,
  published: z.boolean().optional(),
  publishedAt: optionalDate,
});

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const list = await posts()
      .createQueryBuilder("post")
      .orderBy("post.publishedAt", "DESC", "NULLS FIRST")
      .addOrderBy("post.createdAt", "DESC")
      .getMany();
    res.json(list);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json(await findPost(req.params.id));
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = parse(postSchema, req.body);
    await ensureMedia(input, { featuredImage: "image" });
    const artist = await getOrCreateArtist();
    const published = input.published ?? false;
    const post = posts().create({
      title: input.title,
      content: input.content,
      excerpt: input.excerpt ?? undefined,
      featuredImage: input.featuredImage ?? undefined,
      published,
      // The public list is sorted by this date, so a published post always gets one.
      publishedAt: input.publishedAt ?? (published ? new Date() : undefined),
      artist,
      artistId: artist.id,
    });
    const saved = await posts().save(post);
    res.status(201).json({ ...saved, artist: undefined });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const input = parse(postSchema.partial(), req.body);
    const post = await findPost(req.params.id);
    const previousImage = post.featuredImage;
    await ensureMedia(changedValues(input as Partial<BlogPost>, post), { featuredImage: "image" });

    assignDefined(post, input as Partial<BlogPost>);
    if (post.published && !post.publishedAt) post.publishedAt = new Date();
    const saved = await posts().save(post);
    if (previousImage !== saved.featuredImage) await releaseMedia(previousImage);
    res.json(saved);
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const post = await findPost(req.params.id);
    await posts().delete(post.id);
    await releaseMedia(post.featuredImage);
    res.status(204).end();
  })
);

export default router;
