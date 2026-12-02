import express, { Response } from "express";
import { AppDataSource } from "../data-source";
import { asyncHandler, isUuid } from "../lib/http";
import { MediaFile } from "../models/MediaFile";

const router = express.Router();
const CHUNK_SIZE = 512 * 1024;

const notFound = (res: Response) => res.status(404).type("text/plain").send("Not found");

const setMediaHeaders = (res: Response, media: MediaFile, etag: string) => {
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("ETag", etag);
  res.setHeader("Last-Modified", new Date(media.createdAt).toUTCString());
  res.setHeader("X-Content-Type-Options", "nosniff");
  // Images and songs are embedded by the public site, which lives on another domain.
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; media-src 'self'; sandbox");
  const asciiName = media.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(media.originalName)}`
  );
};

const findMeta = (id: string) =>
  AppDataSource.getRepository(MediaFile).findOne({
    where: { id },
    select: ["id", "kind", "mimeType", "originalName", "size", "createdAt"],
  });

// Resolves once the response accepts more data, or straight away if the visitor is gone.
const writable = (res: Response) =>
  new Promise<void>((resolve) => {
    if (res.destroyed) return resolve();
    const done = () => {
      res.off("drain", done);
      res.off("close", done);
      resolve();
    };
    res.on("drain", done);
    res.on("close", done);
  });

// Streams [start, end] from the bytea column without loading the whole file in memory.
// The response is destroyed when the visitor leaves the page or seeks elsewhere.
const streamRange = async (res: Response, id: string, start: number, end: number) => {
  for (let position = start; position <= end; position += CHUNK_SIZE) {
    if (res.destroyed) return;
    const length = Math.min(CHUNK_SIZE, end - position + 1);
    const rows = await AppDataSource.query(
      `SELECT substring(data FROM $1 FOR $2) AS chunk FROM media_files WHERE id = $3`,
      [position + 1, length, id]
    );
    if (res.destroyed) return;
    // The file was deleted meanwhile: cut the connection rather than send a short file.
    if (!rows.length) return void res.destroy();
    if (!res.write(rows[0].chunk)) await writable(res);
  }
  res.end();
};

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res);
    const media = await findMeta(req.params.id.toLowerCase());
    if (!media) return notFound(res);

    const etag = `"${media.id}"`;
    setMediaHeaders(res, media, etag);
    if (req.get("if-none-match") === etag) return res.status(304).end();

    res.setHeader("Content-Type", media.mimeType);
    res.setHeader("Accept-Ranges", "bytes");

    let start = 0;
    let end = media.size - 1;
    const ranges = req.headers.range ? req.range(media.size, { combine: true }) : undefined;
    if (ranges === -1) {
      res.setHeader("Content-Range", `bytes */${media.size}`);
      return res.status(416).end();
    }
    if (Array.isArray(ranges) && ranges.type === "bytes" && ranges.length === 1) {
      start = ranges[0].start;
      end = ranges[0].end;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${media.size}`);
    }

    res.setHeader("Content-Length", String(end - start + 1));
    if (req.method === "HEAD" || media.size === 0) return res.end();
    await streamRange(res, media.id, start, end);
  })
);

router.get(
  "/:id/thumb",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) return notFound(res);
    const media = await AppDataSource.getRepository(MediaFile)
      .createQueryBuilder("media")
      .select(["media.id", "media.kind", "media.mimeType", "media.originalName", "media.size", "media.createdAt"])
      .addSelect("media.thumbnail")
      .where("media.id = :id", { id: req.params.id.toLowerCase() })
      .getOne();
    if (!media || media.kind !== "image") return notFound(res);

    // Files without a thumbnail fall back to the full image.
    if (!media.thumbnail) return res.redirect(301, `/media/${media.id}`);

    const etag = `"${media.id}-thumb"`;
    setMediaHeaders(res, media, etag);
    if (req.get("if-none-match") === etag) return res.status(304).end();
    res.type("image/webp").send(media.thumbnail);
  })
);

export default router;
