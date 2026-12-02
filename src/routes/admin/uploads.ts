import express, { NextFunction, Request, Response } from "express";
import multer from "multer";
import { asyncHandler, HttpError } from "../../lib/http";
import { uploadLimiter } from "../../middleware/security";
import { storeUpload, UPLOAD_LIMITS } from "../../services/media";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(UPLOAD_LIMITS.image, UPLOAD_LIMITS.audio),
    files: 1,
    fields: 5,
    parts: 6,
  },
}).single("file");

// Multer errors are turned into readable messages before reaching the route.
const receiveFile = (req: Request, res: Response, next: NextFunction) => {
  upload(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        const maxMb = Math.round(Math.max(UPLOAD_LIMITS.image, UPLOAD_LIMITS.audio) / (1024 * 1024));
        return next(new HttpError(413, `Fichier trop lourd : ${maxMb} Mo maximum.`));
      }
      return next(new HttpError(400, "Envoyez un seul fichier à la fois."));
    }
    next(err);
  });
};

router.post(
  "/",
  uploadLimiter,
  receiveFile,
  asyncHandler(async (req, res) => {
    const kind = req.query.kind;
    if (kind !== "image" && kind !== "audio") throw new HttpError(400, "Type de fichier attendu manquant.");
    if (!req.file) throw new HttpError(400, "Aucun fichier reçu.");

    const media = await storeUpload(req.file, kind);
    res.status(201).json(media);
  })
);

export default router;
