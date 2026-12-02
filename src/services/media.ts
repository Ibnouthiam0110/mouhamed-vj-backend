import path from "path";
import sharp from "sharp";
import { AppDataSource } from "../data-source";
import { HttpError, isUuid } from "../lib/http";
import { MediaFile, MediaKind } from "../models/MediaFile";

// Uploads are rare and the server is small: favour low memory over throughput.
sharp.cache(false);
sharp.concurrency(1);

const MB = 1024 * 1024;
const IMAGE_MAX_EDGE = 2000;
const THUMB_MAX_EDGE = 480;

const limitFromEnv = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const UPLOAD_LIMITS: Record<MediaKind, number> = {
  image: limitFromEnv("UPLOAD_MAX_IMAGE_MB", 15) * MB,
  audio: limitFromEnv("UPLOAD_MAX_AUDIO_MB", 40) * MB,
};

export const mediaUrl = (id: string) => `/media/${id}`;

export const mediaIdFromUrl = (url: string | null | undefined) => {
  const match = /^\/media\/([0-9a-f-]{36})$/i.exec(url ?? "");
  return match && isUuid(match[1]) ? match[1].toLowerCase() : null;
};

type DetectedType = { kind: MediaKind; mimeType: string; extension: string };

const text = (buffer: Buffer, start: number, end: number) => buffer.toString("latin1", start, end);

const isMp3Frame = (buffer: Buffer, offset: number) => {
  if (offset + 4 > buffer.length) return false;
  if (buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0) return false;
  const version = (buffer[offset + 1] >> 3) & 0x03;
  const layer = (buffer[offset + 1] >> 1) & 0x03;
  const bitrate = (buffer[offset + 2] >> 4) & 0x0f;
  const sampleRate = (buffer[offset + 2] >> 2) & 0x03;
  return version !== 1 && layer === 1 && bitrate !== 0 && bitrate !== 0x0f && sampleRate !== 3;
};

const isoBrands = (buffer: Buffer) => {
  const boxSize = buffer.readUInt32BE(0);
  // A real "ftyp" box lists a handful of brands; never scan further than that.
  const end = Math.min(buffer.length, Math.max(16, boxSize), 256);
  const brands = [text(buffer, 8, 12)];
  for (let i = 16; i + 4 <= end; i += 4) brands.push(text(buffer, i, i + 4));
  return brands;
};

// The type is decided from the file content, never from its name or the browser's claim.
export const detectFileType = (buffer: Buffer): DetectedType | null => {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { kind: "image", mimeType: "image/jpeg", extension: ".jpg" };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { kind: "image", mimeType: "image/png", extension: ".png" };
  }
  if (text(buffer, 0, 6) === "GIF87a" || text(buffer, 0, 6) === "GIF89a") {
    return { kind: "image", mimeType: "image/gif", extension: ".gif" };
  }
  if (text(buffer, 0, 4) === "RIFF") {
    const format = text(buffer, 8, 12);
    if (format === "WEBP") return { kind: "image", mimeType: "image/webp", extension: ".webp" };
    if (format === "WAVE") return { kind: "audio", mimeType: "audio/wav", extension: ".wav" };
    return null;
  }
  if (text(buffer, 4, 8) === "ftyp") {
    const brands = isoBrands(buffer);
    if (brands.some((brand) => brand === "avif" || brand === "avis")) {
      return { kind: "image", mimeType: "image/avif", extension: ".avif" };
    }
    if (brands.some((brand) => ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand))) {
      return { kind: "image", mimeType: "image/heic", extension: ".heic" };
    }
    return { kind: "audio", mimeType: "audio/mp4", extension: ".m4a" };
  }
  if (text(buffer, 0, 4) === "OggS") return { kind: "audio", mimeType: "audio/ogg", extension: ".ogg" };
  if (text(buffer, 0, 4) === "fLaC") return { kind: "audio", mimeType: "audio/flac", extension: ".flac" };
  if (text(buffer, 0, 3) === "ID3") return { kind: "audio", mimeType: "audio/mpeg", extension: ".mp3" };
  if (buffer[0] === 0xff && (buffer[1] & 0xf6) === 0xf0) {
    return { kind: "audio", mimeType: "audio/aac", extension: ".aac" };
  }
  // Some MP3 encoders put padding before the first frame.
  const scanEnd = Math.min(buffer.length - 4, 4096);
  for (let i = 0; i <= scanEnd; i++) {
    if (isMp3Frame(buffer, i) && isMp3Frame(buffer, i + frameLength(buffer, i))) {
      return { kind: "audio", mimeType: "audio/mpeg", extension: ".mp3" };
    }
  }
  return null;
};

const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

const frameLength = (buffer: Buffer, offset: number) => {
  const version = (buffer[offset + 1] >> 3) & 0x03;
  const bitrateIndex = (buffer[offset + 2] >> 4) & 0x0f;
  const sampleIndex = (buffer[offset + 2] >> 2) & 0x03;
  const padding = (buffer[offset + 2] >> 1) & 0x01;
  const bitrate = (version === 3 ? BITRATES_V1_L3 : BITRATES_V2_L3)[bitrateIndex] * 1000;
  const sampleRate = SAMPLE_RATES[version]?.[sampleIndex];
  if (!bitrate || !sampleRate) return 1;
  const coefficient = version === 3 ? 144 : 72;
  return Math.floor((coefficient * bitrate) / sampleRate) + padding;
};

const cleanFileName = (name: string, extension: string) => {
  const base = path
    .basename(name || "")
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  const stem = base.replace(/\.[^.]+$/, "") || "fichier";
  return `${stem}${extension}`;
};

// Busboy decodes file names as latin1; browsers send them as UTF-8.
const decodeFileName = (name: string) => {
  const decoded = Buffer.from(name, "latin1").toString("utf8");
  return decoded.includes("�") ? name : decoded;
};

export type StoredMedia = Pick<
  MediaFile,
  "id" | "kind" | "mimeType" | "originalName" | "size" | "width" | "height" | "createdAt"
> & { url: string };

const toStoredMedia = (media: MediaFile): StoredMedia => ({
  id: media.id,
  url: mediaUrl(media.id),
  kind: media.kind,
  mimeType: media.mimeType,
  originalName: media.originalName,
  size: media.size,
  width: media.width,
  height: media.height,
  createdAt: media.createdAt,
});

// Covers the full-resolution mode of 64-megapixel phone cameras while keeping the
// memory needed to decode a photo within what a small server has.
const MAX_IMAGE_PIXELS = 70_000_000;

// Images are re-encoded: this strips EXIF data (GPS position, device),
// applies the camera orientation and keeps pages light for mobile visitors.
const renderImage = async (input: Buffer) => {
  const image = await sharp(input, { failOn: "error", limitInputPixels: MAX_IMAGE_PIXELS })
    .rotate()
    .resize({ width: IMAGE_MAX_EDGE, height: IMAGE_MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  // Made from the already reduced image, so the original is decoded only once.
  const thumbnail = await sharp(image.data)
    .resize({ width: THUMB_MAX_EDGE, height: THUMB_MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 74 })
    .toBuffer();
  return { image, thumbnail };
};

const IMAGE_FORMATS = "JPEG, PNG, WebP ou AVIF";
const AUDIO_FORMATS = "MP3, M4A, WAV, FLAC ou OGG";

export const storeUpload = async (file: Express.Multer.File, expected: MediaKind): Promise<StoredMedia> => {
  const detected = detectFileType(file.buffer);

  if (detected?.mimeType === "image/heic") {
    throw new HttpError(
      415,
      "Les photos HEIC (format iPhone) ne sont pas prises en charge. Enregistrez la photo en JPEG puis réessayez."
    );
  }
  if (!detected || detected.kind !== expected) {
    throw new HttpError(
      415,
      expected === "image"
        ? `Ce fichier n'est pas une image prise en charge (${IMAGE_FORMATS}).`
        : `Ce fichier n'est pas un son pris en charge (${AUDIO_FORMATS}).`
    );
  }
  if (file.size > UPLOAD_LIMITS[expected]) {
    throw new HttpError(413, `Fichier trop lourd : ${Math.round(UPLOAD_LIMITS[expected] / MB)} Mo maximum.`);
  }

  const repository = AppDataSource.getRepository(MediaFile);
  const originalName = cleanFileName(decodeFileName(file.originalname), detected.extension);

  if (detected.kind === "audio") {
    const saved = await repository.save(
      repository.create({
        kind: "audio",
        mimeType: detected.mimeType,
        originalName,
        size: file.size,
        width: null,
        height: null,
        data: file.buffer,
        thumbnail: null,
      })
    );
    return toStoredMedia(saved);
  }

  let rendered: Awaited<ReturnType<typeof renderImage>>;
  try {
    rendered = await renderImage(file.buffer);
  } catch (err) {
    if (err instanceof Error && /pixel limit/i.test(err.message)) {
      throw new HttpError(
        413,
        "Cette photo a une définition trop élevée. Réduisez-la (70 mégapixels au maximum) puis réessayez."
      );
    }
    throw new HttpError(422, "Cette image est endommagée ou illisible.");
  }
  const { image, thumbnail } = rendered;

  const saved = await repository.save(
    repository.create({
      kind: "image",
      mimeType: "image/webp",
      originalName: cleanFileName(originalName, ".webp"),
      size: image.data.length,
      width: image.info.width,
      height: image.info.height,
      data: image.data,
      thumbnail,
    })
  );
  return toStoredMedia(saved);
};

const REFERENCE_CHECKS = `
  EXISTS (SELECT 1 FROM artists WHERE "profileImage" = $1)
  OR EXISTS (SELECT 1 FROM albums WHERE "coverImage" = $1)
  OR EXISTS (SELECT 1 FROM songs WHERE "audioUrl" = $1 OR "coverImage" = $1)
  OR EXISTS (SELECT 1 FROM blog_posts WHERE "featuredImage" = $1 OR content LIKE $2)
  OR EXISTS (SELECT 1 FROM concerts WHERE image = $1)
  OR EXISTS (SELECT 1 FROM gallery WHERE url = $1)
`;

const isReferenced = async (id: string) => {
  const url = mediaUrl(id);
  const rows = await AppDataSource.query(`SELECT (${REFERENCE_CHECKS}) AS used`, [url, `%${url}%`]);
  return Boolean(rows[0]?.used);
};

// Checks that uploaded files referenced by a form still exist and are of the expected
// kind (a song cannot be used as a cover). Other references (site paths, links) are left as is.
export const ensureMedia = async (
  input: Record<string, unknown>,
  expected: Record<string, MediaKind>
) => {
  const wanted = Object.entries(expected)
    .map(([field, kind]) => ({ field, kind, id: mediaIdFromUrl(typeof input[field] === "string" ? input[field] : null) }))
    .filter((entry): entry is { field: string; kind: MediaKind; id: string } => entry.id !== null);
  if (!wanted.length) return;

  const rows: Array<{ id: string; kind: MediaKind }> = await AppDataSource.query(
    `SELECT id::text AS id, kind FROM media_files WHERE id = ANY($1::uuid[])`,
    [[...new Set(wanted.map((entry) => entry.id))]]
  );
  const kinds = new Map(rows.map((row) => [row.id, row.kind]));

  const fields: Record<string, string> = {};
  for (const { field, kind, id } of wanted) {
    const found = kinds.get(id);
    if (!found) fields[field] = "Ce fichier n'est plus disponible. Ajoutez-le à nouveau.";
    else if (found !== kind) fields[field] = kind === "image" ? "Choisissez une image." : "Choisissez un fichier audio.";
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Vérifiez les fichiers signalés.", fields);
};

// Deletes the stored files behind these URLs once nothing points to them any more.
export const releaseMedia = async (...urls: Array<string | null | undefined>) => {
  const ids = [...new Set(urls.map(mediaIdFromUrl).filter((id): id is string => Boolean(id)))];
  for (const id of ids) {
    try {
      if (!(await isReferenced(id))) await AppDataSource.getRepository(MediaFile).delete(id);
    } catch (err) {
      console.error(`Could not release media ${id}:`, err);
    }
  }
};

// Files uploaded from a form that was never saved. They are kept for a week
// so a page left open does not lose its attachments.
export const purgeOrphanMedia = async (olderThanHours = 7 * 24) => {
  const checks = REFERENCE_CHECKS.replace(/\$1/g, `('/media/' || m.id::text)`).replace(
    /\$2/g,
    `('%/media/' || m.id::text || '%')`
  );
  // For DELETE statements TypeORM returns [rows, affectedCount].
  const [, removed] = await AppDataSource.query(
    `DELETE FROM media_files m
      WHERE m."createdAt" < NOW() - make_interval(hours => $1)
        AND NOT (${checks})`,
    [olderThanHours]
  );
  return Number(removed) || 0;
};

// Audio and images are already compressed: storing them uncompressed lets
// Postgres read a byte range without decoding the whole value.
export const prepareMediaStorage = async () => {
  await AppDataSource.query(
    `ALTER TABLE media_files ALTER COLUMN data SET STORAGE EXTERNAL, ALTER COLUMN thumbnail SET STORAGE EXTERNAL`
  );
};
