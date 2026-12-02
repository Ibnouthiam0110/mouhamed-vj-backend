import { z } from "zod";
import { HttpError } from "./http";
import { normalizeYoutubeUrl } from "./youtube";

z.config(z.locales.fr());

export { z };

const MEDIA_PATH_RE = /^\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Files that already ship with the public site (public/images, public/uploads...).
const SITE_PATH_RE = /^\/[\p{L}\p{N}\p{M}_\-./%()'!&+,;=@~ ]+$/u;

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
};

const isSitePath = (value: string) =>
  SITE_PATH_RE.test(value) && !value.startsWith("//") && !value.includes("..");

// Anything under /media/ must be the exact address of an uploaded file.
export const isMediaReference = (value: string) =>
  /^\/media\//i.test(value) ? MEDIA_PATH_RE.test(value) : isSitePath(value) || isHttpUrl(value);

const tooLong = (max: number) => `${max} caractères maximum.`;

// Empty strings coming from forms are stored as NULL. `undefined` means "leave unchanged".
const blankToNull = (value: string | null | undefined) => (value === "" ? null : value);

export const requiredText = (max: number, message = "Ce champ est obligatoire.") =>
  z.string({ error: message }).trim().min(1, message).max(max, tooLong(max));

export const optionalText = (max: number) =>
  z.string().trim().max(max, tooLong(max)).nullish().transform(blankToNull);

export const optionalHttpUrl = z
  .string()
  .trim()
  .max(500, tooLong(500))
  .nullish()
  .transform(blankToNull)
  .refine((value) => value == null || isHttpUrl(value), "Le lien doit commencer par https://");

// Uploaded file ids are stored in lower case so that every reference to a file looks the same.
const normalizeMedia = (value: string) => (MEDIA_PATH_RE.test(value) ? value.toLowerCase() : value);

export const optionalMedia = z
  .string()
  .trim()
  .max(500, tooLong(500))
  .nullish()
  .transform(blankToNull)
  .refine((value) => value == null || isMediaReference(value), "Fichier invalide.")
  .transform((value) => (value == null ? value : normalizeMedia(value)));

export const requiredMedia = z
  .string({ error: "Ajoutez un fichier." })
  .trim()
  .min(1, "Ajoutez un fichier.")
  .max(500, tooLong(500))
  .refine(isMediaReference, "Fichier invalide.")
  .transform(normalizeMedia);

const toDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  return year >= 1900 && year <= 2200 ? date : null;
};

export const optionalDate = z
  .string()
  .trim()
  .nullish()
  .transform((value, ctx) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const date = toDate(value);
    if (!date) {
      ctx.addIssue({ code: "custom", message: "Date invalide." });
      return z.NEVER;
    }
    return date;
  });

export const requiredDate = z
  .string({ error: "La date est obligatoire." })
  .trim()
  .min(1, "La date est obligatoire.")
  .transform((value, ctx) => {
    const date = toDate(value);
    if (!date) {
      ctx.addIssue({ code: "custom", message: "Date invalide." });
      return z.NEVER;
    }
    return date;
  });

export const optionalYoutubeUrl = z
  .string()
  .trim()
  .max(500, tooLong(500))
  .nullish()
  .transform((value, ctx) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const normalized = normalizeYoutubeUrl(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "Ce lien YouTube n'est pas reconnu." });
      return z.NEVER;
    }
    return normalized;
  });

export const uuidField = (message = "Identifiant invalide.") =>
  z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, message);

export const parse = <T extends z.ZodType>(schema: T, data: unknown): z.output<T> => {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new HttpError(400, "Vérifiez les champs signalés.", fields);
  }
  return result.data;
};

// Values of a PATCH request that differ from what is stored.
export const changedValues = <T extends object>(input: Partial<T>, current: T) =>
  Object.fromEntries(
    Object.entries(input).filter(([key, value]) => value !== undefined && value !== (current as Record<string, unknown>)[key])
  ) as Partial<T>;

// Copies only the keys that were actually sent, so PATCH requests leave other columns untouched.
export const assignDefined = <T extends object>(target: T, values: Partial<T>) => {
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) (target as Record<string, unknown>)[key] = value;
  }
  return target;
};
