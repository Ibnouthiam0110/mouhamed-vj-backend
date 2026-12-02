import express from "express";
import { asyncHandler, HttpError } from "../lib/http";
import { requireAuth, requirePersonalPassword } from "../middleware/auth";
import { adminApiLimiter, noStore, publicSiteUrl, verifyAdminRequest } from "../middleware/security";
import { AppDataSource } from "../data-source";
import { AdminUser } from "../models/AdminUser";
import { UPLOAD_LIMITS } from "../services/media";
import accountRoutes from "./admin/account";
import albumRoutes from "./admin/albums";
import artistRoutes from "./admin/artist";
import authRoutes, { serializeAdmin } from "./admin/auth";
import concertRoutes from "./admin/concerts";
import dashboardRoutes from "./admin/dashboard";
import galleryRoutes from "./admin/gallery";
import postRoutes from "./admin/posts";
import songRoutes from "./admin/songs";
import uploadRoutes from "./admin/uploads";

const router = express.Router();

router.use(noStore);
router.use(adminApiLimiter);
router.use(express.json({ limit: "1mb" }));
router.use(verifyAdminRequest);

router.use(authRoutes);

// Everything below requires a signed-in administrator.
router.use(requireAuth);
router.use(requirePersonalPassword);

router.get(
  "/session",
  asyncHandler(async (req, res) => {
    const user = await AppDataSource.getRepository(AdminUser).findOne({ where: { id: req.admin!.id } });
    if (!user) throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.");
    res.json({
      user: serializeAdmin(user),
      config: {
        siteUrl: publicSiteUrl(),
        maxImageSize: UPLOAD_LIMITS.image,
        maxAudioSize: UPLOAD_LIMITS.audio,
      },
    });
  })
);

router.use("/account", accountRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/artist", artistRoutes);
router.use("/albums", albumRoutes);
router.use("/songs", songRoutes);
router.use("/gallery", galleryRoutes);
router.use("/concerts", concertRoutes);
router.use("/blog", postRoutes);
router.use("/media", uploadRoutes);

router.use((_req, res) => {
  res.status(404).json({ error: "Ressource introuvable." });
});

export default router;
